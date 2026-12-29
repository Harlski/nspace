# nspace

> ## Alpha Notice
> This project is currently in **alpha** and is **100% vibe-coded with guidance**.  
> Expect rough edges: some implementations may be sub-optimal, and there may be security vulnerabilities, bugs/glitches, incomplete guides, or gaps in the codebase.
>
> nspace is open sourced so anyone can help improve Nimiq Space.  
> You only need a **Nimiq wallet** to log in, and the project is designed to avoid collecting user PII.

A multiplayer isometric social space built with **Nimiq wallet** authentication, **WebSocket** multiplayer, and **Three.js** 3D rendering. Walk around, build structures, place signposts, and claim tiles in the collaborative canvas room.

🌐 **Live Demo**: [https://nimiq.space](https://nimiq.space)

## ✨ Features

- **Wallet-based Authentication**: Sign in with Nimiq wallet (or dev mode for local testing)
- **Real-time Multiplayer**: WebSocket-powered synchronized player movement and interactions
- **Building System**: Place and customize blocks with various shapes (cubes, ramps, hexagons) and colors
- **Canvas Room**: Claim tiles with your identicon and compete on the leaderboard
- **Pixel Room**: Collaborative **500×500** floor painting only (no blocks) — reach it from the **Commons** north door; starts as a field of varied tile colors
- **Signposts**: Leave messages on tiles (hub / your rooms; rules vary by room — see signboards guide)
- **Admin Tools**: Lock objects, manage rooms, and moderate content
- **NPCs**: Server-side “fake players” that wander rooms when `FAKE_PLAYER_COUNT` is greater than 0 (random destinations, guest-style names — not LLM-driven)
- **Multiple Rooms**: **Hub** (central home), **Commons** (open communal build), canvas, and pixel rooms with portal teleportation

## 🚀 Quick Start

### Prerequisites

- **Node.js 20–26** (**22 LTS recommended**; see `.nvmrc`). If `npm install` fails building `better-sqlite3` (common on very new Node), switch with `mise use node@22` or `nvm use`, then reinstall.
- **npm** (comes with Node.js)

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/Harlski/nspace.git
   cd nspace
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   
   **Client:**
   ```bash
   cp client/.env.example client/.env.development
   ```
   
   **Server:**
   ```bash
   cp server/.env.example server/.env
   ```
   
   The default values are already configured for local development. `npm run dev` also creates these files (and payout/analytics sidecars) from `.env.example` when missing.

   **QR Pay login on a phone / LAN:** keep `PUBLIC_BASE_URL` unset so share/QR links use the auto-detected LAN IP + `DEV_CLIENT_PORT` (default `5173`), or set an explicit origin in `server/.env` (for example `PUBLIC_BASE_URL=http://192.168.1.10:5173` or a tunnel URL). The phone must be able to open that origin. Opening the desktop app via `localhost` is fine - the QR still embeds the LAN IP from the server when available.

4. **Start the development server**
   ```bash
   npm run dev
   ```
   
   This runs the **client** (Vite), **game server**, and **payout service** together. Open [http://localhost:5173](http://localhost:5173) in your browser.
   
   For client + server only (no payout sidecar): `npm run dev:game`.

5. **Payout wallet (mining balance in the HUD)**
   
   The top-bar NIM balance reads the payout hot wallet via the sidecar. Local `npm run dev` sets `NIM_PAYOUT_DEV_FAKE_BALANCE=1` so if the sidecar cannot sync chain consensus yet, the HUD still shows a **fake** balance (default 100 NIM) and mining claims stay fund-gated as if funded. Live balance wins whenever the sidecar responds. Incoming payment verification is unchanged.
   
   If you turn the fake off and see **"No more NIM to earn :("**, check:
   
   1. **Payout service running** — included in `npm run dev` (port `3091`).
   2. **Matching secrets** — `PAYOUT_SERVICE_API_SECRET` in `server/.env` must match `payout-service/.env` (see `.env.example` files; dev default: `dev-insecure-local-payout-secret`).
   3. **Funded signer** — set `NIM_PAYOUT_PRIVATE_KEY` in `payout-service/.env` to a **testnet** wallet with NIM. Generate one: `server/scripts/generate-nimiq-wallet.sh` (or paste an existing testalbatross key).
   
   First run auto-creates `payout-service/.env` and `analytics-service/.env` from `.env.example` if missing. Restart `npm run dev` after editing env files. `/analytics` needs the Analytics Service on port `3092` (`ANALYTICS_SERVICE_URL` + matching `ANALYTICS_SERVICE_API_SECRET`).

6. **Login**
   
   Click **"Dev login"** to enter without a wallet. For production, use **"Connect wallet"** with the Nimiq Hub.

## 🎮 Controls

| Action | Key/Input |
|--------|-----------|
| Walk | Click on walkable floor tiles |
| Zoom, turn the camera (touch) | Pinch, or twist with two fingers |
| Build Mode | `B` key |
| Floor Expand Mode | `F` key |
| Chat | `Enter` to focus, type message, `Enter` to send |
| Zoom | Mouse wheel, or pinch on a trackpad (`Ctrl` + wheel also works) |
| Place Block | Click empty tile in build mode; on touch, slide to aim and lift |
| Edit Block | Click existing block in build mode |
| Cancel/Close | `Esc` |
| Buttons without a mouse | `Tab` / `Shift+Tab` to move on, `Enter` or `Space` to press |
| Character profile | `C` (toggle) |
| Achievements | `Y` (toggle; signed-in wallet; not guests) |
| My Rooms browser | `O` (toggle; signed-in wallet; not guests) |
| Bag (usable items) | `I` (toggle; also Player Menu → Bag; not guests) |
| Fullscreen | Button in top-right |

### Stream / OBS capture (optional)

For a HUD-less overview of the Pixel board (e.g. 24/7 stream):

- `/?room=pixel&stream=1` — cinema mode (no HUD, continuous render, top-down view with slow pan across the board). **Server-side:** only allowlisted wallets may connect with `?stream=1` (configure via **`/admin/settings`** or **`STREAM_OBSERVER_ADDRESSES`** on the game server; spaces in the address are optional); others are rejected (use a dedicated stream-bot wallet).
- Add `&streamDebug=1` for an on-screen pan tuning panel (speed + edge insets)
- Add `&streamFollow=1` to cycle panned overview and random player spotlight (~30s isometric follow with smooth top-down ↔ iso transition)
- Add `&noScroll=1` to keep the overview camera fixed on the room center (no slow pan)
- Add `&streamChat=1` to show the chat panel on stream
- Optional: `&webglRenderScale=0.5`–`1` (defaults to **1** when `stream` is set — use 1 for sharpest pixels)
- **`/pixels.png`** — live 500×500 PNG of the Pixel board (1 pixel per tile); refreshes on reload; served from the game API (Vercel rewrite to API host on split deploy)

Use a dedicated wallet for the stream bot; run capture on a separate GPU host from the game server when the hub is busy.

### Building

- **Build Mode (`B`)**: Place blocks, ramps, hexagons on empty tiles
- **Edit Blocks**: Click placed blocks to change color, shape, height, or make walkable
- **Lock Blocks** (Admin only): Prevent non-admins from editing specific objects
- **Signposts**: Create message signs that display on hover (**Commons** / owner rooms; not on canvas; the central **Hub** is admin-only for placement)

## 🌐 Network/LAN Testing

Vite dev server binds to all interfaces. To test on your phone or another device:

1. Note the "Network" URL from the Vite startup logs (e.g., `http://192.168.x.x:5173`)
2. Ensure your firewall allows incoming connections on ports **5173** (dev client) and **3001** (API/WebSocket server)
3. Open the network URL on your other device

## 📦 Production Build

```bash
# Set a secure JWT secret
export JWT_SECRET=$(openssl rand -base64 32)

# DO NOT set DEV_AUTH_BYPASS in production

# Build client and server
npm run build

# Start the server (serves both API and built client)
npm run start
```

The server will serve the built client from `client/dist` and listen on port 3001 by default. Access at `http://your-server:3001`

### Docker Deployment

**Quick Start:**

```bash
# 1. Create .env file with secure JWT secret
echo "JWT_SECRET=$(openssl rand -base64 32)" > .env

# Or copy and edit the example
cp .env.example .env
# Edit .env and set a secure JWT_SECRET

# 2. Build and run
docker compose build
docker compose up -d

# 3. Check logs
docker compose logs -f
```

Optional **incoming payment intent** sidecar (separate container; does not run unless you enable the Compose profile and set `PAYMENT_INTENT_*` — see [docker-deployment.md](docker-deployment.md)):

```bash
docker compose --profile payment up -d
```

**Important:** The server requires `JWT_SECRET` to be set and will refuse to start without it in production mode.

See [docker-deployment.md](docker-deployment.md) for detailed Docker deployment guide, including automated CI/CD deployment with GitHub Actions.

## 🔧 Configuration

### Server Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `JWT_SECRET` | **Yes** | - | Secret for signing JWT session tokens |
| `DEV_AUTH_BYPASS` | No | `0` | Set to `1` to allow dev login (NEVER in production!) |
| `PORT` | No | `3001` | HTTP server port |
| `FAKE_PLAYER_COUNT` | No | `2` | Number of NPC bots per room (0-32) |

### Client Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `VITE_DEV_AUTH_BYPASS` | No | `0` | Set to `1` to show dev login button |
| `VITE_ADMIN_ENABLED` | No | `false` | Show admin overlay UI |
| `VITE_HUB_URL` | No | `https://hub.nimiq.com` | Nimiq Hub URL for wallet authentication |

## 🏗️ Project Structure

```
nspace/
├── client/              # Vite + Three.js frontend
│   ├── src/
│   │   ├── game/       # Game engine, rendering, physics
│   │   ├── ui/         # HUD, menus, overlays
│   │   ├── auth/       # Nimiq wallet integration
│   │   └── net/        # WebSocket client
│   └── .env.example    # Client environment template
├── server/              # Node.js + WebSocket backend
│   ├── src/
│   │   ├── rooms.ts    # Room state, multiplayer logic
│   │   ├── auth.ts     # JWT authentication
│   │   └── eventLog.ts # Gameplay event logging
│   ├── data/           # Persisted world state (gitignored)
│   └── .env.example    # Server environment template
├── docs/               # Project markdown (guides, specs, contributing)
└── README.md           # Short pointer into docs/
```

## 🛠️ Development

### Running Components Separately

**Terminal 1 - Server:**
```bash
# Loads JWT_SECRET + DEV_AUTH_BYPASS from server/.env (copy from .env.example if missing)
npm run dev -w server
```

**Terminal 2 - Client:**
```bash
npm run dev -w client
```

### Admin Configuration

To grant admin privileges, edit `server/src/config.ts`:

```typescript
export const ADMIN_ADDRESSES = new Set([
  "NQ97 4M1T 4TGD VC7F LHLQ Y2DY 425N 5CVH M02Y",  // Example address
  // Add your wallet addresses here
]);
```

Admins can:
- Lock/unlock objects to prevent editing
- Place signposts in the central **Hub** (players can place in the **Commons** and in **rooms they own**, within build range; **canvas** disallows signpost placement)
- Update or remove **any** signboard’s message (`updateSignboard` / `removeSignboard`)
- Access admin overlay (if `VITE_ADMIN_ENABLED=true`; see [process.md](process.md)).

See [signboards-admin-guide.md](signboards-admin-guide.md) for protocol details.

## 📚 Documentation

| Resource | Description |
|----------|-------------|
| [README.md](README.md) | Documentation index (this folder) |
| [build.md](build.md) | Architecture, tech stack, message flow |
| [features-checklist.md](features-checklist.md) | Implemented features |
| [process.md](process.md) | Development workflow, extending features |
| [deploy-github-docker.md](deploy-github-docker.md) | CI/CD deployment guide |
| [tile.md](tile.md) | Tile art and mesh design specifications |
| [localization.md](localization.md) | i18n status and entry point |
| [signboards-admin-guide.md](signboards-admin-guide.md) | Signboard placement and WS messages |

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines

- Follow TypeScript best practices
- Test multiplayer interactions thoroughly
- Update documentation for new features
- Keep server/client message contracts in sync

## ⚠️ Security Notes

- **Never commit** `.env` files or secrets to the repository
- **Never enable** `DEV_AUTH_BYPASS` in production
- Use a **strong random string** for `JWT_SECRET` in production
- Every `/api/admin/*` route needs the session of an admin wallet (`ADMIN_ADDRESSES` in `server/src/config.ts`); sending the daily stats needs an analytics manager (`ANALYTICS_MANAGER_WALLETS`). Set both lists to your own wallets before you deploy your own server
- Review `server/src/config.ts` before making the repository public

## 🐛 Known Limitations

- Browser back/forward navigation blocking is best-effort
- Mobile touch UX needs polish
- Some OS-level shortcuts cannot be fully disabled

## 📝 License

[MIT License](../LICENSE) — see LICENSE file in repository root

## 🙏 Acknowledgments

- Built with [Nimiq](https://nimiq.com) blockchain technology
- Powered by [Three.js](https://threejs.org) for 3D rendering
- Uses [Vite](https://vitejs.dev) for fast development builds

## 📧 Support

For issues, questions, or feature requests, please [open an issue](https://github.com/Harlski/nspace/issues).

---

Made with ❤️ for the Nimiq community
