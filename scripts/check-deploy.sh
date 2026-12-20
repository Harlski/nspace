#!/usr/bin/env bash
# Post-deploy check for 0.11.x (The Shaper, USD pricing, payment monitor).
#
# Run on the server from the repo root (where docker-compose.yml lives):
#   bash scripts/check-deploy.sh               # read-only checks
#   bash scripts/check-deploy.sh --send-test   # also sends a Telegram test alert
#
# Reads config from inside the running containers (what the app actually sees),
# never prints secret values, and changes nothing unless --send-test is given.

set -uo pipefail

SEND_TEST=0
[[ "${1:-}" == "--send-test" ]] && SEND_TEST=1

if [[ -t 1 ]]; then R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; B=$'\e[1m'; N=$'\e[0m'; else R= G= Y= B= N=; fi
FAILS=0; WARNS=0
ok()   { echo "  ${G}✔${N} $*"; }
warn() { echo "  ${Y}!${N} $*"; WARNS=$((WARNS+1)); }
fail() { echo "  ${R}✘${N} $*"; FAILS=$((FAILS+1)); }
hdr()  { echo; echo "${B}$*${N}"; }

DC="docker compose"
$DC version >/dev/null 2>&1 || DC="docker-compose"
[[ -f docker-compose.yml ]] || { echo "Run this from the nspace repo root (docker-compose.yml not found)."; exit 2; }

running() { $DC ps --status running --services 2>/dev/null | grep -qx "$1"; }

# ---------------------------------------------------------------- containers
hdr "1. Containers and versions"
WANT=$(node -p "require('./package.json').version" 2>/dev/null || grep -m1 '"version"' package.json | sed -E 's/.*"([0-9.]+)".*/\1/')
echo "  repo checkout: $WANT ($(git log -1 --format='%h %cs' 2>/dev/null))"

if running nspace; then
  V=$($DC exec -T nspace node -p "require('/app/package.json').version" 2>/dev/null | tr -d '\r')
  [[ "$V" == "$WANT" ]] && ok "nspace container runs $V" \
    || fail "nspace container runs ${V:-unknown}, repo is $WANT: rebuild with  $DC up -d --build nspace"
else
  fail "nspace container is not running"
fi

PI=0
if running payment-intent; then
  PI=1
  if $DC exec -T payment-intent sh -c 'grep -rqs anySender dist/' 2>/dev/null; then
    ok "payment-intent container has the 0.11 build (any-wallet phone pay, scan fix)"
  else
    fail "payment-intent container is an old build: $DC --profile payment up -d --build payment-intent"
  fi
else
  fail "payment-intent is not running (Shaper checkout needs it): $DC --profile payment up -d --build payment-intent"
fi
running payout && ok "payout running" || warn "payout not running"

# ---------------------------------------------------------------- env
hdr "2. Game server configuration (as the nspace container sees it)"
if running nspace; then
$DC exec -T nspace node --input-type=module - <<'JS' 2>&1
const e = (k) => String(process.env[k] ?? "").trim();
const G="\x1b[32m✔\x1b[0m", Y="\x1b[33m!\x1b[0m", R="\x1b[31m✘\x1b[0m";
const out = (s, m) => console.log(`  ${s} ${m}`);
const mask = (a) => { const c = a.replace(/\s+/g, ""); return c.length > 8 ? `${c.slice(0,4)}…${c.slice(-4)}` : "(set)"; };
const isNq = (a) => /^NQ\d{2}[0-9A-Z]{32}$/i.test(a.replace(/\s+/g, ""));

// The Shaper (the live mode is set in /admin/settings; env is only the default until then)
out(G, `SHAPER_ENABLED=${e("SHAPER_ENABLED") || "(unset → off)"} (default only; the live Off / Admin only / On is in /admin/settings, see section 4)`);
e("SHOP_ENABLED") === "0" ? out(R, "SHOP_ENABLED=0 hard-closes the Shop (The Shaper needs it). Remove it")
  : out(G, "SHOP_ENABLED not forcing the Shop closed");
const seed = e("SHAPER_CATALOG_SEED") || "draft (default in production)";
out(seed === "off" ? Y : G, `SHAPER_CATALOG_SEED=${seed}${seed === "off" ? ": items are never created at boot" : ""}`);
e("COSMETIC_DEV_PRICE_NIM") ? out(R, "COSMETIC_DEV_PRICE_NIM is set: every item sells at the dev price. Remove it in production")
  : out(G, "COSMETIC_DEV_PRICE_NIM not set");

// Payments
e("PAYMENT_INTENT_SERVICE_URL") ? out(G, `PAYMENT_INTENT_SERVICE_URL=${e("PAYMENT_INTENT_SERVICE_URL")}`) : out(R, "PAYMENT_INTENT_SERVICE_URL not set");
e("PAYMENT_INTENT_API_SECRET") ? out(G, "PAYMENT_INTENT_API_SECRET set") : out(R, "PAYMENT_INTENT_API_SECRET not set: game server can't create intents");
const cr = e("PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS");
if (!cr) out(R, "PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS not set: Shaper payments go to the payout hot wallet and the backup can't watch the Shaper wallet from boot");
else if (!isNq(cr)) out(R, `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS doesn't look like an NQ address (${mask(cr)})`);
else out(G, `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS ${mask(cr)}`);
const net = e("NIM_NETWORK") || "(unset → testalbatross)";
net === "mainalbatross" ? out(G, "NIM_NETWORK=mainalbatross")
  : out(R, `NIM_NETWORK=${net}: the payment backup watches the wrong chain. Set NIM_NETWORK=mainalbatross in .env`);
e("PAYMENT_INTENT_NIM_RPC_URL") && out(G, `PAYMENT_INTENT_NIM_RPC_URL=${e("PAYMENT_INTENT_NIM_RPC_URL")}`);

// Alerts
const tok = e("TELEGRAM_BOT_TOKEN"), chat = e("PAYMENT_ALERTS_TELEGRAM_CHAT_ID") || e("TELEGRAM_CHAT_ID");
tok ? out(G, "TELEGRAM_BOT_TOKEN set") : out(R, "TELEGRAM_BOT_TOKEN not set: no payment alerts");
chat ? out(G, e("PAYMENT_ALERTS_TELEGRAM_CHAT_ID") ? "PAYMENT_ALERTS_TELEGRAM_CHAT_ID set (own payments chat)" : "TELEGRAM_CHAT_ID set (alerts go to the feedback chat)")
     : out(R, "TELEGRAM_CHAT_ID / PAYMENT_ALERTS_TELEGRAM_CHAT_ID not set: no payment alerts");
/^(0|false|off|no)$/i.test(e("PAYMENT_ALERTS_ENABLED")) && out(R, "PAYMENT_ALERTS_ENABLED=0: payment alerts are off");
out(G, `PAYMENT_ALERTS_LEVEL=${e("PAYMENT_ALERTS_LEVEL") || "all"} (all = every payment, for hypercare; issues = failures only)`);
/^off$/i.test(e("PAYMENT_MONITOR_BACKUP")) ? out(Y, "PAYMENT_MONITOR_BACKUP=off: no independent backup check") : out(G, "backup light client enabled");

// USD pricing
e("NIM_USD_RATE_OVERRIDE") ? out(Y, `NIM_USD_RATE_OVERRIDE=${e("NIM_USD_RATE_OVERRIDE")}: NIM price is pinned, not live`)
  : out(G, "NIM/USD rate is live (CoinGecko)");

// Auth
const js = e("JWT_SECRET");
!js || js === "dev-insecure-change-me" ? out(R, "JWT_SECRET missing or the dev default") : out(G, "JWT_SECRET set");
e("DEV_AUTH_BYPASS") && out(R, "DEV_AUTH_BYPASS is set in production. Remove it");
JS
fi

hdr "3. Payment-intent service configuration"
if [[ $PI == 1 ]]; then
  GS=$($DC exec -T nspace sh -c 'printf %s "$PAYMENT_INTENT_API_SECRET" | sha256sum' 2>/dev/null | cut -c1-16)
  PS=$($DC exec -T payment-intent sh -c 'printf %s "$PAYMENT_INTENT_API_SECRET" | sha256sum' 2>/dev/null | cut -c1-16)
  [[ -n "$GS" && "$GS" == "$PS" ]] && ok "API secret matches the game server" || fail "PAYMENT_INTENT_API_SECRET differs between nspace and payment-intent"
  GN=$($DC exec -T nspace sh -c 'printf %s "${NIM_NETWORK:-testalbatross}"' 2>/dev/null)
  PN=$($DC exec -T payment-intent sh -c 'printf %s "${NIM_NETWORK:-testalbatross}"' 2>/dev/null)
  [[ "$GN" == "$PN" ]] && ok "NIM_NETWORK matches ($PN)" || fail "NIM_NETWORK differs: nspace=$GN payment-intent=$PN"
  $DC exec -T payment-intent sh -c '[ -n "$PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS" ]' 2>/dev/null \
    && ok "payment-intent has PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS" \
    || fail "payment-intent lacks PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS (cosmetics pay the main recipient)"
  if $DC logs --no-log-prefix payment-intent 2>/dev/null | grep -q 'nspace.cosmetic.unlock pays to its own recipient'; then
    ok "log: 'nspace.cosmetic.unlock pays to its own recipient'"
  else
    warn "log line 'pays to its own recipient' not found (restart payment-intent after setting the address, or logs rotated)"
  fi
  if curl -fsS -m 5 http://127.0.0.1:3090/health >/dev/null 2>&1; then ok "payment-intent /health OK"; else fail "payment-intent /health not reachable on 127.0.0.1:3090"; fi
else
  warn "skipped (payment-intent not running)"
fi

# ---------------------------------------------------------------- live state
hdr "4. Live state (admin API, short-lived admin token minted inside the container)"
if running nspace; then
$DC exec -T -e SEND_TEST=$SEND_TEST nspace node --input-type=module - <<'JS' 2>&1
import jwt from "jsonwebtoken";
const G="\x1b[32m✔\x1b[0m", Y="\x1b[33m!\x1b[0m", R="\x1b[31m✘\x1b[0m";
const out = (s, m) => console.log(`  ${s} ${m}`);
const base = process.env.CHECK_BASE_URL || `http://127.0.0.1:${process.env.PORT || 3001}`;
const { ADMIN_ADDRESSES } = await import(process.env.CHECK_CONFIG_PATH || "/app/server/dist/config.js");
const token = jwt.sign({ sub: [...ADMIN_ADDRESSES][0] }, String(process.env.JWT_SECRET || ""), { expiresIn: 120 });
const api = async (path, method = "GET") => {
  const r = await fetch(base + path, { method, headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${method} ${path} → HTTP ${r.status}`);
  return r.json();
};
const nim = (luna) => (Number(BigInt(luna)) / 1e5).toLocaleString("en-US", { maximumFractionDigits: 2 });
const step = async (name, fn) => { try { await fn(); } catch (err) { out(R, `${name}: ${err.message}`); } };

await step("health", async () => { await api("/api/health"); out(G, "game server /api/health OK"); });

await step("shop", async () => {
  const s = await api("/api/admin/settings");
  s.shopEnabled && s.shopEnvEnabled ? out(G, "Shop is open")
    : out(R, `Shop is closed (admin toggle ${s.shopEnabled ? "on" : "OFF"}, env ${s.shopEnvEnabled ? "on" : "OFF"}). Open it in /admin/settings`);
});

await step("shaper", async () => {
  const s = await api("/api/admin/settings");
  const src = s.shaperMode ? "set in /admin/settings" : "from SHAPER_ENABLED";
  const m = s.shaperModeEffective;
  if (m === "public") s.shaperPublicReachable ? out(G, `The Shaper is ON for everyone (${src})`)
    : out(R, `The Shaper is ON but the Shop is closed, so players can't enter (${src})`);
  else if (m === "admin") out(Y, `The Shaper is ADMIN ONLY: players can't enter or buy (${src}). Switch to On in /admin/settings to launch`);
  else out(R, `The Shaper is OFF (${src}). Set Admin only or On in /admin/settings`);
});

await step("catalog", async () => {
  const { entries } = await api("/api/admin/cosmetics/catalog");
  const shaper = entries.filter((x) => x.collection === "The Shaper");
  const by = {}; for (const x of shaper) by[x.status] = (by[x.status] || 0) + 1;
  const summary = Object.entries(by).map(([k, v]) => `${v} ${k}`).join(", ") || "none";
  if (!shaper.length) out(R, "No Shaper catalog entries: check SHAPER_CATALOG_SEED isn't 'off' and restart");
  else if (!by.published) out(R, `Shaper items: ${summary}. Nothing is for sale: publish them in /admin/cosmetics`);
  else out(by.draft ? Y : G, `Shaper items: ${summary}${by.draft ? " (drafts aren't for sale; publish in /admin/cosmetics)" : ""}`);
});

await step("pricing", async () => {
  const p = await api("/api/admin/cosmetics/pricing");
  if (!p.settings.enabled) { out(Y, "USD pricing is OFF (catalog NIM prices are used). Toggle at /admin/pricing"); return; }
  if (!p.rate) { out(R, "USD pricing is on but no NIM/USD rate yet: catalog prices apply until CoinGecko answers (outbound HTTPS?)"); return; }
  const ageMin = Math.round((Date.now() - Number(p.rate.atMs)) / 60000);
  out(ageMin > 30 ? Y : G, `USD pricing on, 1 NIM = $${p.rate.usd} (${p.rate.source}, ${ageMin} min old)`);
  out(G, "tiers: " + p.tiers.map((t) => `${t.rarity} $${t.usd}=${t.nimLuna ? nim(t.nimLuna) : "?"} NIM (${t.publishedItems} live)`).join(", "));
});

await step("payment monitor", async () => {
  const m = await api("/api/admin/payments/monitor");
  m.alerts.enabled ? out(G, `payment alerts on (level: ${m.alerts.level})`) : out(R, "payment alerts OFF (Telegram not configured or PAYMENT_ALERTS_ENABLED=0)");
  m.rpc.height ? out(G, `main RPC node ${m.rpc.url} at block ${m.rpc.height}`) : out(R, `main RPC node ${m.rpc.url}: ${m.rpc.error || "no height yet"}`);
  const b = m.backup;
  if (!b.enabled) out(Y, "backup light client disabled");
  else if (b.consensus) out(G, `backup light client in consensus at block ${b.headHeight}, watching ${b.watching} wallet(s)`);
  else out(R, `backup light client NOT in consensus${b.error ? `: ${b.error}` : ""} (normal for ~30 s after boot)`);
  if (b.enabled && b.watching === 0) out(R, "backup watches no wallets: set PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS");
  if (m.rpc.height && b.headHeight && Math.abs(m.rpc.height - b.headHeight) > 120)
    out(Y, `RPC and backup disagree by ${Math.abs(m.rpc.height - b.headHeight)} blocks`);
  m.activeIssues.length ? m.activeIssues.forEach((i) => out(R, `active issue: ${i.title}${i.detail ? ` (${i.detail})` : ""}`))
    : out(G, "no active payment issues");
  out(G, `${m.open} open intent(s), ${m.recent.length} recent tracked`);
});

await step("telegram", async () => {
  const tok = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (!tok) return;
  const r = await fetch(`https://api.telegram.org/bot${tok}/getMe`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  j.ok ? out(G, `Telegram bot token valid (@${j.result.username})`) : out(R, `Telegram rejected the bot token (HTTP ${r.status})`);
});

if (process.env.SEND_TEST === "1") await step("test alert", async () => {
  const r = await api("/api/admin/payments/monitor/test-alert", "POST");
  r.queued === false ? out(R, "test alert not sent (alerts disabled)") : out(G, "test alert sent: check the Telegram chat");
});
JS
fi

# ---------------------------------------------------------------- summary
hdr "Summary"
LIVE_FAILS=$($DC logs --since 10m nspace 2>/dev/null | grep -ciE 'payment-monitor.*(error|fail)' || true)
[[ "${LIVE_FAILS:-0}" -gt 0 ]] && warn "$LIVE_FAILS payment-monitor error line(s) in the last 10 min of nspace logs:  $DC logs --since 10m nspace | grep -i payment-monitor"
echo "  Lines marked ✘ above need fixing; ! are worth a look. (Sections 2 and 4 print their own ✘/!.)"
[[ $SEND_TEST == 0 ]] && echo "  Re-run with --send-test to push a test alert to Telegram."
exit 0
