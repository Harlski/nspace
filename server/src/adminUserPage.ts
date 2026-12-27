import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
} from "./mainSiteTypography.js";
import { analyticsTopbarCss, analyticsTopbarHtml } from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";
import {
  playerShareCardScript,
  playerStatsCss,
  playerStatsSharedScript,
} from "./playerStatsPage.js";

/**
 * `/admin/user/:profile` — admin player page.
 *
 * Shows the player's own `/stats` layout (hero, earnings, activity, achievements,
 * payouts, share card; shared renderers from `playerStatsPage.ts`) plus admin-only cards:
 * moderation (chat mute, mining restriction, mining challenge, username, tutorial),
 * chat drill-down (original text, who saw it, surrounding conversation), login
 * history, and identity. Admin-only cards use a violet accent and an "Admin" tag.
 *
 * Data: `GET /api/admin/player`, `GET /api/admin/player/stats`,
 * `GET /api/admin/player/activity`, `GET /api/admin/player/lifespan`, `GET /api/admin/chat`, `GET /api/admin/chat/message`;
 * actions: `POST /api/admin/moderation`.
 */
export function adminUserPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="robots" content="noindex"/>
  <title>Player - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    html { scrollbar-gutter: stable; color-scheme: dark; }
    ${playerStatsCss()}
    ${adminPlayerCss()}
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("moderation")}
  <div id="wrap" class="ps ps--admin">
    <p class="ps-empty"><span class="ap-spin" aria-hidden="true"></span>Loading player…</p>
  </div>
  <script>
${playerStatsSharedScript()}
${playerShareCardScript()}
${adminPlayerScript()}
  </script>
</body>
</html>`;
}

function adminPlayerCss(): string {
  return `
    .ps--admin { --ps-admin: #a78bfa; --ps-admin-strong: #c4b5fd; --ps-admin-soft: rgba(167, 139, 250, 0.07);
      --ps-admin-border: rgba(167, 139, 250, 0.34); --ps-bad: #f87171; --ps-bad-soft: rgba(248, 113, 113, 0.12);
      margin-top: 0.75rem; }

    /* Admin strip: marks the whole page as staff-only without shouting. */
    .ap-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 10px 14px;
      border: 1px solid var(--ps-admin-border); border-radius: 12px; background: var(--ps-admin-soft); }
    .ap-bar__badge { display: inline-flex; align-items: center; gap: 6px; font-size: 0.72rem; font-weight: 800;
      letter-spacing: 0.08em; text-transform: uppercase; color: var(--ps-admin-strong); }
    .ap-bar__badge svg { width: 14px; height: 14px; }
    .ap-bar__text { color: var(--ms-muted-bright); font-size: 0.8rem; flex: 1 1 240px; }
    .ap-bar__text a { color: var(--ms-link); }
    .ap-search { display: flex; gap: 6px; flex: 0 1 300px; min-width: 0; }
    .ap-search input { flex: 1; min-width: 0; }

    .ap-input, .ap-search input, .ap-select, .ap-textarea {
      background: var(--ms-bg); color: var(--ms-text); border: 1px solid var(--ms-border-soft); border-radius: 8px;
      padding: 7px 10px; font: inherit; font-size: 0.84rem; box-sizing: border-box; }
    .ap-input:focus, .ap-search input:focus, .ap-select:focus, .ap-textarea:focus {
      outline: 2px solid var(--ps-admin); outline-offset: 0; border-color: transparent; }
    .ap-textarea { width: 100%; min-height: 64px; resize: vertical; }

    .ps-card--admin { border-color: var(--ps-admin-border);
      background: linear-gradient(180deg, var(--ps-admin-soft), transparent 120px), var(--ms-surface); }
    .ps-card--admin > h2, .ap-head h2 { display: flex; align-items: center; gap: 8px; }
    .ap-tag { font-size: 0.62rem; font-weight: 800; letter-spacing: 0.08em; padding: 2px 7px; border-radius: 999px;
      color: var(--ps-admin-strong); border: 1px solid var(--ps-admin-border); text-transform: uppercase; }
    .ap-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px;
      margin-bottom: 12px; }
    .ap-head h2 { margin: 0; }
    .ps--admin .ps-card--hero { border-left: 3px solid var(--ps-admin); }
    .ps-note--admin { color: var(--ps-admin-strong); }

    .ap-pill { display: inline-flex; align-items: center; gap: 5px; padding: 2px 9px; border-radius: 999px;
      font-size: 0.74rem; font-weight: 700; margin-right: 6px; border: 1px solid transparent; }
    .ap-pill::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    .ap-pill--online { color: var(--ps-good); background: rgba(74, 222, 128, 0.1); }
    .ap-pill--offline { color: var(--ms-muted-bright); background: rgba(159, 176, 199, 0.08); }
    .ap-pill--bad { color: var(--ps-bad); background: var(--ps-bad-soft); }
    .ap-pill--ok { color: var(--ms-muted-bright); border-color: var(--ms-border); }
    .ap-pill--ok::before { background: var(--ps-good); }

    .ps-btn--sm { padding: 5px 10px; font-size: 0.78rem; }
    .ps-btn--danger { color: var(--ps-bad); border-color: rgba(248, 113, 113, 0.4); }
    .ps-btn--danger:hover { border-color: var(--ps-bad); background: var(--ps-bad-soft); }
    .ps-btn--danger-solid { background: #b91c1c; border-color: #b91c1c; color: #fff; }
    .ps-btn--danger-solid:hover { border-color: #dc2626; background: #dc2626; }
    .ps-btn--admin { background: rgba(167, 139, 250, 0.16); border-color: var(--ps-admin-border); color: var(--ps-admin-strong); }
    .ps-btn--admin:hover { border-color: var(--ps-admin); }
    .ps-btn[disabled] { opacity: 0.55; cursor: progress; }
    .ap-hero-actions { display: flex; flex-direction: column; gap: 6px; }
    @media (max-width: 720px) { .ap-hero-actions { flex-direction: row; flex-wrap: wrap; } }

    /* Moderation rows */
    .ap-mod { display: grid; }
    .ap-mod__row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; align-items: center;
      padding: 12px 0; border-top: 1px solid var(--ms-border); }
    .ap-mod__row:first-child { border-top: 0; padding-top: 2px; }
    .ap-mod__title { font-weight: 700; font-size: 0.9rem; color: var(--ms-text); display: flex; align-items: center;
      gap: 8px; flex-wrap: wrap; }
    .ap-mod__desc { color: var(--ms-muted); font-size: 0.78rem; margin-top: 3px; }
    .ap-mod__actions { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
    .ap-mod__form { grid-column: 1 / -1; display: grid; gap: 8px; padding: 12px; border-radius: 10px;
      background: var(--ms-surface-raised); border: 1px solid var(--ps-admin-border); }
    .ap-mod__form[hidden] { display: none; }
    .ap-mod__form p { margin: 0; font-size: 0.82rem; color: var(--ms-muted-bright); }
    .ap-mod__form .ap-mod__actions { justify-content: flex-start; }
    .ap-steps { display: inline-flex; gap: 4px; }
    .ap-step { font-size: 0.7rem; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--ms-border);
      color: var(--ms-muted-bright); font-weight: 700; }
    .ap-step.is-done { color: var(--ps-good); border-color: rgba(74, 222, 128, 0.35); }
    .ap-status { font-size: 0.8rem; min-height: 1.2em; margin-top: 8px; color: var(--ms-muted-bright); }
    .ap-status:empty { display: none; }
    .ap-status.is-ok { color: var(--ps-good); }
    .ap-status.is-err { color: var(--ps-bad); }
    @media (max-width: 560px) {
      .ap-mod__row { grid-template-columns: 1fr; }
      .ap-mod__actions { justify-content: flex-start; }
    }

    /* Chat drill-down */
    .ap-chat__filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
    .ap-chat__filters .ap-input { flex: 1 1 180px; min-width: 0; }
    .ap-chat__filters label { font-size: 0.8rem; color: var(--ms-muted-bright); display: inline-flex; gap: 6px; align-items: center; }
    .ap-chat__summary { font-size: 0.78rem; color: var(--ms-muted); margin: 0 0 8px; }
    .ap-chat__list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--ms-border); border-radius: 10px;
      overflow: hidden; }
    .ap-chat__item + .ap-chat__item { border-top: 1px solid var(--ms-border); }
    .ap-chat__row { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 74px minmax(0, 1fr) auto;
      gap: 10px; align-items: baseline; width: 100%; padding: 8px 12px; cursor: pointer; font-size: 0.86rem; }
    .ap-chat__row:hover { background: rgba(255, 255, 255, 0.03); }
    .ap-chat__row:focus-visible { outline: 2px solid var(--ps-admin); outline-offset: -2px; }
    .ap-chat__item.is-open > .ap-chat__row { background: var(--ps-admin-soft); }
    .ap-chat__time { color: var(--ms-muted); font-size: 0.76rem; font-variant-numeric: tabular-nums; }
    .ap-chat__text { color: var(--ms-text); overflow-wrap: anywhere; }
    .ap-chat__meta { display: flex; gap: 6px; align-items: center; }
    .ap-chip-room { font-size: 0.7rem; color: var(--ms-muted-bright); border: 1px solid var(--ms-border);
      border-radius: 999px; padding: 1px 7px; white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
    .ap-chip-filtered { font-size: 0.68rem; font-weight: 800; color: #fbbf24; background: rgba(251, 191, 36, 0.12);
      border-radius: 999px; padding: 1px 7px; }
    .ap-chat__detail { padding: 12px 14px 14px; background: var(--ms-surface-raised); border-top: 1px dashed var(--ps-admin-border);
      display: grid; gap: 12px; font-size: 0.84rem; }
    .ap-kv { display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 4px 12px; }
    .ap-kv dt { color: var(--ms-muted); font-size: 0.78rem; }
    .ap-kv dd { margin: 0; overflow-wrap: anywhere; }
    .ap-orig { padding: 6px 10px; border-radius: 8px; background: rgba(251, 191, 36, 0.08); border-left: 3px solid #fbbf24; }
    .ap-ctx { list-style: none; margin: 0; padding: 0; border-left: 2px solid var(--ms-border); }
    .ap-ctx li { padding: 3px 0 3px 10px; display: grid; grid-template-columns: 52px minmax(0, 120px) minmax(0, 1fr); gap: 8px;
      font-size: 0.82rem; }
    .ap-ctx li.is-target { background: rgba(167, 139, 250, 0.06); }
    .ap-ctx li.is-clicked { background: rgba(167, 139, 250, 0.18); box-shadow: inset 2px 0 0 var(--ps-admin); }
    .ap-ctx .who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ms-muted-bright); }
    .ap-ctx .who a { color: var(--ms-link); text-decoration: none; }
    .ap-ctx .who a:hover { text-decoration: underline; }
    .ap-audience { display: flex; flex-wrap: wrap; gap: 4px; }
    .ap-audience a { font-size: 0.72rem; color: var(--ms-link); text-decoration: none; border: 1px solid var(--ms-border);
      border-radius: 999px; padding: 1px 7px; font-family: "Fira Mono", ui-monospace, monospace; }
    .ap-chat__more { display: flex; justify-content: center; margin-top: 10px; }
    @media (max-width: 560px) {
      .ap-chat__row { grid-template-columns: 1fr auto; }
      .ap-chat__row .ap-chat__time { grid-column: 1 / -1; }
      .ap-kv { grid-template-columns: 1fr; }
      .ap-ctx li { grid-template-columns: 44px minmax(0, 1fr); }
      .ap-ctx li .msg { grid-column: 1 / -1; }
    }

    /* Lifespan */
    .ap-life { display: grid; grid-template-columns: minmax(150px, 210px) minmax(0, 1fr); gap: 14px; align-items: center;
      padding: 12px; margin-bottom: 14px; border: 1px solid var(--ms-border); border-radius: 10px; background: var(--ms-surface-raised); }
    .ap-life__score { display: flex; flex-direction: column; gap: 6px; }
    .ap-life__label { font-size: 0.72rem; color: var(--ms-muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    .ap-life__num { font-size: 1.6rem; font-weight: 800; line-height: 1; }
    .ap-life__num small { font-size: 0.78rem; font-weight: 600; color: var(--ms-muted-bright); margin-left: 6px; }
    .ap-meter { height: 6px; border-radius: 999px; background: var(--ms-border); overflow: hidden; }
    .ap-meter i { display: block; height: 100%; border-radius: 999px; }
    .ap-life .ps-tiles { margin: 0; }
    @media (max-width: 560px) { .ap-life { grid-template-columns: 1fr; } }

    /* Login history */
    .ap-seg { display: inline-flex; border: 1px solid var(--ms-border-soft); border-radius: 8px; overflow: hidden; }
    .ap-seg button { all: unset; cursor: pointer; padding: 5px 12px; font-size: 0.78rem; font-weight: 700; color: var(--ms-muted-bright); }
    .ap-seg button[aria-pressed="true"] { background: rgba(167, 139, 250, 0.18); color: var(--ps-admin-strong); }
    .ap-seg button:focus-visible { outline: 2px solid var(--ps-admin); outline-offset: -2px; }
    .ap-timeline svg { width: 100%; height: auto; display: block; }
    .ap-bars { display: grid; height: 88px; gap: 2px; align-items: end; margin-top: 10px; }
    .ap-bar { position: relative; height: 100%; background: var(--ms-surface-raised); border-radius: 2px; }
    .ap-bar-conn, .ap-bar-act { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 2px; }
    .ap-bar-conn { background: #2b5ea7; }
    .ap-bar-act { background: #4ade80; }
    .ap-bar-ticks { display: grid; gap: 2px; margin-top: 3px; color: var(--ms-muted); font-size: 0.64rem; }
    .ap-bar-ticks span { text-align: center; overflow: hidden; white-space: nowrap; }
    .ap-table-wrap { overflow-x: auto; margin-top: 10px; }
    .ap-table { width: 100%; border-collapse: collapse; font-size: 0.78rem; }
    .ap-table th, .ap-table td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--ms-border); white-space: nowrap; }
    .ap-table th { color: var(--ms-muted); font-weight: 600; }

    .ap-wallet { font-family: "Fira Mono", ui-monospace, monospace; font-size: 0.78rem; color: var(--ms-muted-bright);
      overflow-wrap: anywhere; }
    .ap-spin { display: inline-block; width: 0.75rem; height: 0.75rem; margin-right: 0.4rem; vertical-align: -2px;
      border: 2px solid var(--ms-border-soft); border-top-color: var(--ps-admin); border-radius: 50%;
      animation: ap-spin 0.8s linear infinite; }
    @keyframes ap-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .ap-spin { animation: none; } }
  `;
}

/** Admin-only page script. Relies on helpers from `playerStatsSharedScript()`. Plain ES5, no backticks. */
function adminPlayerScript(): string {
  return `
(function () {
  var AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];
  var CHAT_CONTEXT_MS = 5 * 60 * 1000;
  var token = "";
  var player = null;
  var stats = null;
  var statsError = "";
  var chatRows = [];
  var chatCursor = null;
  var chatLoading = false;
  var chatFilter = { q: "", room: "", filteredOnly: false };
  var openChatKey = "";
  var activityHours = 24;

  var SHIELD_SVG = "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' aria-hidden='true'><path d='M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z'/></svg>";

  function profileKeyFromPath() {
    var parts = location.pathname.split("/").filter(Boolean);
    if (parts.length >= 3 && parts[0] === "admin" && parts[1] === "user") {
      try { return decodeURIComponent(parts[2]); } catch (e) { return parts[2]; }
    }
    return "";
  }
  function readAuthToken() {
    if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
    for (var i = 0; i < AUTH_KEYS.length; i++) {
      var t = sessionStorage.getItem(AUTH_KEYS[i]);
      if (t) return t;
    }
    return "";
  }
  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ authorization: "Bearer " + token }, opts.headers || {});
    var r = await fetch(path, Object.assign({}, opts, { headers: headers, cache: "no-store" }));
    var body = {};
    try { body = await r.json(); } catch (e) { body = {}; }
    return { status: r.status, body: body };
  }
  function $(id) { return document.getElementById(id); }
  function fmtUtc(at) {
    if (typeof at !== "number" || !isFinite(at)) return "-";
    return new Date(at).toISOString().replace("T", " ").slice(0, 16) + " UTC";
  }
  function fmtClock(at) {
    var d = new Date(at);
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function fmtSpan(ms) {
    var n = Math.max(0, Math.floor(Number(ms) || 0));
    var m = Math.floor(n / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24);
    m = m % 60; h = h % 24;
    var parts = [];
    if (d) parts.push(d + "d");
    if (h) parts.push(h + "h");
    if (m || !parts.length) parts.push(m + "m");
    return parts.join(" ");
  }
  function walletShort(w) {
    var c = String(w || "").replace(/ /g, "").toUpperCase();
    return c.length <= 8 ? c : c.slice(0, 4) + "\\u2026" + c.slice(-4);
  }
  function profileHref(w) { return "/admin/user/" + encodeURIComponent(String(w || "").replace(/ /g, "")); }
  function pill(kind, label) { return "<span class='ap-pill ap-pill--" + kind + "'>" + esc(label) + "</span>"; }
  function adminTag() { return "<span class='ap-tag'>Admin</span>"; }

  /* ---------- Page skeleton ---------- */
  function renderSkeleton() {
    $("wrap").innerHTML =
      "<div class='ap-bar' role='note'>" +
      "<span class='ap-bar__badge'>" + SHIELD_SVG + "Admin view</span>" +
      "<span class='ap-bar__text'>What this player sees on their stats page, plus moderation tools. " +
      "<a href='/admin/moderation'>Moderation lists</a> &middot; <a href='/admin/chat'>Chat log</a></span>" +
      "<form class='ap-search' id='apSearch' role='search'><input name='q' placeholder='Username or NQ wallet' aria-label='Open another player'/>" +
      "<button class='ps-btn ps-btn--sm ps-btn--admin' type='submit'>Open</button></form>" +
      "</div>" +
      "<div id='apHero'></div>" +
      "<section class='ps-card ps-card--admin' id='apMod' aria-labelledby='apModH'></section>" +
      "<div id='apStats'><section class='ps-card'><p class='ps-empty'><span class='ap-spin'></span>Loading stats\\u2026</p></section></div>" +
      "<section class='ps-card ps-card--admin' id='apChat' aria-labelledby='apChatH'></section>" +
      "<section class='ps-card ps-card--admin' id='apLogin' aria-labelledby='apLoginH'></section>" +
      "<div class='ps-row2' id='apIdentityRow'></div>";
    $("apSearch").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var q = String(new FormData(ev.target).get("q") || "").trim();
      if (!q) return;
      var isWallet = /^nq/i.test(q);
      location.href = isWallet ? profileHref(q) : "/admin/user/" + encodeURIComponent(q);
    });
  }

  /* ---------- Hero ---------- */
  function heroPills() {
    var pr = player.presence || {}, mod = player.moderation || {};
    return (
      (pr.online ? pill("online", "Online in " + (pr.roomId || "?")) : pill("offline", "Offline")) +
      (mod.channelMuted ? pill("bad", "Chat muted") : "") +
      (mod.miningRestricted ? pill("bad", "Mining restricted") : "") +
      (mod.usernameSetBanned ? pill("bad", "Name changes banned") : "")
    );
  }
  function heroActions() {
    return "<div class='ap-hero-actions'>" +
      "<button type='button' class='ps-btn ps-btn--sm' id='apCopyWallet'>Copy wallet</button>" +
      (stats ? "<a class='ps-btn ps-btn--sm' href='#psShare'>Share card</a>" : "") +
      "<a class='ps-btn ps-btn--sm' href='/admin/replay?player=" + encodeURIComponent(player.wallet) + "'>Watch visits</a>" +
      "<a class='ps-btn ps-btn--sm' href='#apChat'>Chat</a>" +
      "<a class='ps-btn ps-btn--sm' href='#apMod'>Moderate</a>" +
      "</div>";
  }
  function renderHero() {
    var el = $("apHero");
    if (!el || !player) return;
    document.title = (player.displayName || "Player") + " - Admin - Nimiq Space";
    if (stats) {
      el.innerHTML = psHeroHtml(stats, { admin: true, heroMetaExtraHtml: heroPills(), heroActionHtml: heroActions() });
    } else {
      el.innerHTML = "<section class='ps-card ps-card--hero'><div class='ps-hero'><div class='ps-hero__main'>" +
        "<p class='ps-hero__name'>" + esc(player.displayName || "Player") + "</p>" +
        "<p class='ps-hero__meta'>" + heroPills() + "</p></div>" + heroActions() + "</div></section>";
    }
    $("apCopyWallet").addEventListener("click", function () {
      copyText(player.wallet, this, "Copied");
    });
  }
  function copyText(text, btn, done) {
    var orig = btn.textContent;
    function ok() { btn.textContent = done; setTimeout(function () { btn.textContent = orig; }, 1400); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, function () { window.prompt("Copy:", text); });
    else window.prompt("Copy:", text);
  }

  /* ---------- Moderation ---------- */
  var MOD_FORMS = {
    mute: { text: "Mute chat for this player? Their messages will be blocked until you unmute.", confirm: "Mute chat", danger: true },
    unmute: { text: "Unmute chat for this player?", confirm: "Unmute" },
    ban_mining: { text: "Restrict mining for this player? Block-claim payouts are held, not sent, until you lift it.",
      confirm: "Restrict mining", danger: true, note: true },
    allow_mining: { text: "Lift the mining restriction? Held block-claim payouts will be sent.", confirm: "Allow mining" },
    challenge: { text: "Send this player a mining challenge now? They must pass it to keep claiming blocks.", confirm: "Send challenge", danger: true },
    set_username: { text: "Set a custom username for this player.", confirm: "Save username", username: true },
    clear_username: { text: "Clear this player's custom username? They go back to their wallet name.", confirm: "Clear username", danger: true },
    ban_name: { text: "Stop this player from changing their username?", confirm: "Ban name changes", danger: true },
    allow_name: { text: "Let this player change their username again?", confirm: "Allow name changes" },
    tutorial_reset: { text: "Reset the tutorial? They need Mine \\u2192 Pay \\u2192 Exit again on their next Nimiq Pay session.", confirm: "Reset tutorial", danger: true }
  };
  function modRow(id, title, statePill, desc, buttons) {
    return "<div class='ap-mod__row' data-row='" + id + "'>" +
      "<div><div class='ap-mod__title'>" + esc(title) + statePill + "</div><div class='ap-mod__desc'>" + desc + "</div></div>" +
      "<div class='ap-mod__actions'>" + buttons + "</div>" +
      "<div class='ap-mod__form' hidden></div></div>";
  }
  function modBtn(act, label, kind) {
    return "<button type='button' class='ps-btn ps-btn--sm" + (kind ? " ps-btn--" + kind : "") + "' data-open='" + act + "'>" + esc(label) + "</button>";
  }
  function renderModeration() {
    var el = $("apMod");
    if (!el || !player) return;
    var mod = player.moderation || {};
    var t = player.tutorial || {};
    var steps = t.steps || {};
    var stepsHtml = "<span class='ap-steps'>" +
      ["Mine", "Pay", "Exit"].map(function (s) {
        var done = !!steps[s.toLowerCase()];
        return "<span class='ap-step" + (done ? " is-done" : "") + "'>" + s + (done ? " \\u2713" : "") + "</span>";
      }).join("") + "</span>";
    el.innerHTML =
      "<h2 id='apModH'>Moderation " + adminTag() + "</h2>" +
      "<div class='ap-mod'>" +
      modRow("chat", "Chat",
        mod.channelMuted ? pill("bad", "Muted") : pill("ok", "Open"),
        "Muted players can't send chat messages. Use the chat section below to review what they said.",
        mod.channelMuted ? modBtn("unmute", "Unmute") : modBtn("mute", "Mute chat", "danger")) +
      modRow("mining", "Mining",
        mod.miningRestricted ? pill("bad", "Restricted") : pill("ok", "Allowed"),
        (mod.miningRestricted && mod.miningNote ? "Note: " + esc(mod.miningNote) + ". " : "") +
        "While restricted, block-claim payouts are held, not sent. Maze, goal and admin rewards still go out.",
        (mod.miningRestricted ? modBtn("allow_mining", "Allow mining") : modBtn("ban_mining", "Restrict mining", "danger")) +
        modBtn("challenge", "Send challenge")) +
      modRow("username", "Username",
        (player.username ? pill("ok", player.username) : pill("offline", "No custom name")) +
        (mod.usernameSetBanned ? pill("bad", "Changes banned") : ""),
        "Set or clear the name others see, or stop the player from changing it.",
        modBtn("set_username", "Set\\u2026") +
        (player.username ? modBtn("clear_username", "Clear", "danger") : "") +
        (mod.usernameSetBanned ? modBtn("allow_name", "Allow changes") : modBtn("ban_name", "Ban changes", "danger"))) +
      modRow("tutorial", "Tutorial", " " + stepsHtml,
        t.needsTutorialWhenPay ? "Needs the lesson on their next Nimiq Pay login."
          : "Completed" + (t.completedAt ? " " + esc(fmtUtc(t.completedAt)) : "") + ".",
        modBtn("tutorial_reset", "Reset", "danger")) +
      "</div><div class='ap-status' id='apModStatus' role='status' aria-live='polite'></div>";
    el.querySelectorAll("button[data-open]").forEach(function (b) {
      b.addEventListener("click", function () { openModForm(b); });
    });
  }
  function openModForm(btn) {
    var act = btn.getAttribute("data-open");
    var cfg = MOD_FORMS[act];
    var row = btn.closest(".ap-mod__row");
    var form = row.querySelector(".ap-mod__form");
    $("apMod").querySelectorAll(".ap-mod__form").forEach(function (f) { if (f !== form) { f.hidden = true; f.innerHTML = ""; } });
    if (!form.hidden && form.getAttribute("data-act") === act) { form.hidden = true; form.innerHTML = ""; return; }
    form.setAttribute("data-act", act);
    form.innerHTML = "<p>" + esc(cfg.text) + "</p>" +
      (cfg.note ? "<label class='ap-mod__desc' for='apNote'>Note for other admins (optional)</label><textarea class='ap-textarea' id='apNote' maxlength='300' placeholder='Why is this wallet restricted?'></textarea>" : "") +
      (cfg.username ? "<input class='ap-input' id='apUname' maxlength='32' value='" + esc(player.username || "") + "' aria-label='New username'/>" : "") +
      "<div class='ap-mod__actions'>" +
      "<button type='button' class='ps-btn ps-btn--sm " + (cfg.danger ? "ps-btn--danger-solid" : "ps-btn--admin") + "' data-confirm>" + esc(cfg.confirm) + "</button>" +
      "<button type='button' class='ps-btn ps-btn--sm' data-cancel>Cancel</button></div>";
    form.hidden = false;
    var focusEl = form.querySelector("textarea, input") || form.querySelector("[data-confirm]");
    if (focusEl) focusEl.focus();
    form.querySelector("[data-cancel]").addEventListener("click", function () { form.hidden = true; form.innerHTML = ""; btn.focus(); });
    form.querySelector("[data-confirm]").addEventListener("click", function () { void runModAction(act, form); });
  }
  var MOD_ERRORS = {
    username_taken: "That username is taken.", username_cooldown: "Username was changed recently; try again later.",
    cannot_target_admin: "Admins can't be challenged.", cannot_target_self: "You can't challenge yourself.",
    already_open: "A challenge is already open for this player.", forbidden: "Not allowed."
  };
  async function runModAction(act, form) {
    var status = $("apModStatus");
    var body = { target: player.wallet };
    if (act === "mute" || act === "unmute") { body.action = "channel_mute"; body.muted = act === "mute"; }
    else if (act === "ban_mining" || act === "allow_mining") {
      body.action = "mining_ban"; body.banned = act === "ban_mining";
      var note = form.querySelector("#apNote");
      if (note && note.value.trim()) body.note = note.value.trim();
    }
    else if (act === "challenge") body.action = "mining_challenge";
    else if (act === "set_username") { body.action = "set_username"; body.username = String(form.querySelector("#apUname").value || "").trim(); }
    else if (act === "clear_username") body.action = "clear_username";
    else if (act === "ban_name" || act === "allow_name") { body.action = "username_ban"; body.banned = act === "ban_name"; }
    else if (act === "tutorial_reset") body.action = "tutorial_reset";
    else return;
    form.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
    status.className = "ap-status";
    status.textContent = "Saving\\u2026";
    var out = await api("/api/admin/moderation", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
    });
    if (out.status !== 200) {
      form.querySelectorAll("button").forEach(function (b) { b.disabled = false; });
      var code = out.body && out.body.error ? String(out.body.error) : "HTTP " + out.status;
      status.className = "ap-status is-err";
      status.textContent = MOD_ERRORS[code] || ("Failed: " + code);
      return;
    }
    if (out.body && out.body.player) player = out.body.player;
    else await reloadPlayer();
    renderHero();
    renderModeration();
    renderIdentity();
    $("apModStatus").className = "ap-status is-ok";
    $("apModStatus").textContent = MOD_FORMS[act].confirm + ": done.";
  }

  /* ---------- Stats (shared renderers) ---------- */
  function renderStatsSections() {
    var el = $("apStats");
    if (!el) return;
    if (!stats) {
      el.innerHTML = "<section class='ps-card'><p class='ps-empty'>" + esc(statsError || "Stats unavailable.") + "</p></section>";
      return;
    }
    var opts = { admin: true };
    el.innerHTML = "<div class='ps'>" + psEarningsHtml(stats, opts) + psActivityHtml(stats, opts) + psAchievementsAndPayoutsHtml(stats, opts) + psShareHtml(opts) + "</div>";
    wireChart(stats.earnings);
    wireShare(stats, opts);
  }

  /* ---------- Chat drill-down ---------- */
  function chatKey(m) { return m.roomId + "|" + m.fromAddress + "|" + m.at; }
  function filteredChat() {
    var q = chatFilter.q.toLowerCase();
    return chatRows.filter(function (m) {
      if (chatFilter.room && m.roomId !== chatFilter.room) return false;
      if (chatFilter.filteredOnly && !m.hasOriginal) return false;
      if (q && String(m.text || "").toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
  }
  function renderChatShell() {
    var el = $("apChat");
    if (!el || !player) return;
    el.innerHTML =
      "<div class='ap-head'><h2 id='apChatH'>Chat " + adminTag() + "</h2>" +
      "<a class='ps-btn ps-btn--sm' href='" + esc(player.chatLogUrl || ("/admin/chat?wallet=" + encodeURIComponent(player.wallet))) + "'>Open in chat log</a></div>" +
      "<div class='ap-chat__filters'>" +
      "<input class='ap-input' id='apChatQ' type='search' placeholder='Search loaded messages' aria-label='Search messages'/>" +
      "<select class='ap-select' id='apChatRoom' aria-label='Room'><option value=''>All rooms</option></select>" +
      "<label><input type='checkbox' id='apChatFiltered'/> Changed by chat filter</label>" +
      "</div>" +
      "<p class='ap-chat__summary' id='apChatSummary'></p>" +
      "<ul class='ap-chat__list' id='apChatList'></ul>" +
      "<div class='ap-chat__more'><button type='button' class='ps-btn ps-btn--sm' id='apChatMore' hidden>Load older messages</button></div>";
    $("apChatQ").addEventListener("input", function (ev) { chatFilter.q = ev.target.value; renderChatList(); });
    $("apChatRoom").addEventListener("change", function (ev) { chatFilter.room = ev.target.value; renderChatList(); });
    $("apChatFiltered").addEventListener("change", function (ev) { chatFilter.filteredOnly = ev.target.checked; renderChatList(); });
    $("apChatMore").addEventListener("click", function () { void loadChat(false); });
  }
  function renderChatList() {
    var list = $("apChatList");
    if (!list) return;
    var rooms = {};
    var changed = 0;
    chatRows.forEach(function (m) { rooms[m.roomId] = (rooms[m.roomId] || 0) + 1; if (m.hasOriginal) changed++; });
    var sel = $("apChatRoom");
    var roomIds = Object.keys(rooms).sort(function (a, b) { return rooms[b] - rooms[a]; });
    sel.innerHTML = "<option value=''>All rooms (" + roomIds.length + ")</option>" + roomIds.map(function (r) {
      return "<option value='" + esc(r) + "'" + (chatFilter.room === r ? " selected" : "") + ">" + esc(r) + " (" + rooms[r] + ")</option>";
    }).join("");
    var rows = filteredChat();
    $("apChatSummary").textContent = chatRows.length
      ? chatRows.length + " message" + (chatRows.length === 1 ? "" : "s") + " loaded (last 7 days)" +
        (changed ? ", " + changed + " changed by the chat filter" : "") +
        (rows.length !== chatRows.length ? ". Showing " + rows.length + "." : ".") + " Click a message for details."
      : "";
    if (!chatRows.length) {
      list.innerHTML = "<li class='ap-chat__item'><p class='ps-empty' style='padding:12px'>" + (chatLoading ? "<span class='ap-spin'></span>Loading\\u2026" : "No chat in the last 7 days.") + "</p></li>";
    } else if (!rows.length) {
      list.innerHTML = "<li class='ap-chat__item'><p class='ps-empty' style='padding:12px'>No loaded messages match.</p></li>";
    } else {
      list.innerHTML = rows.map(function (m) {
        var k = chatKey(m);
        var open = k === openChatKey;
        return "<li class='ap-chat__item" + (open ? " is-open" : "") + "' data-key='" + esc(k) + "'>" +
          "<button type='button' class='ap-chat__row' aria-expanded='" + open + "'>" +
          "<span class='ap-chat__time' title='" + esc(fmtUtc(m.at)) + "'>" + esc(fmtAgo(m.at)) + "</span>" +
          "<span class='ap-chat__text'>" + esc(m.text || "") + "</span>" +
          "<span class='ap-chat__meta'>" + (m.hasOriginal ? "<span class='ap-chip-filtered'>filtered</span>" : "") +
          "<span class='ap-chip-room'>" + esc(m.roomId) + "</span></span></button>" +
          (open ? "<div class='ap-chat__detail' id='apChatDetail'><p class='ps-empty'><span class='ap-spin'></span>Loading details\\u2026</p></div>" : "") +
          "</li>";
      }).join("");
      list.querySelectorAll(".ap-chat__row").forEach(function (b) {
        b.addEventListener("click", function () {
          var key = b.parentNode.getAttribute("data-key");
          openChatKey = openChatKey === key ? "" : key;
          renderChatList();
          if (openChatKey) {
            var m = chatRows.filter(function (r) { return chatKey(r) === openChatKey; })[0];
            if (m) void loadChatDetail(m);
          }
        });
      });
      if (openChatKey) {
        var still = rows.some(function (m) { return chatKey(m) === openChatKey; });
        if (!still) openChatKey = "";
      }
    }
    var more = $("apChatMore");
    if (more) { more.hidden = !chatCursor; more.disabled = chatLoading; }
  }
  async function loadChat(reset) {
    if (!player || chatLoading) return;
    if (reset) { chatRows = []; chatCursor = null; openChatKey = ""; }
    chatLoading = true;
    renderChatList();
    var q = "/api/admin/chat?wallet=" + encodeURIComponent(player.wallet) + "&limit=100";
    if (chatCursor) q += "&cursor=" + encodeURIComponent(chatCursor);
    var out = await api(q);
    chatLoading = false;
    if (out.status === 200) {
      chatRows = chatRows.concat((out.body && out.body.messages) || []);
      chatCursor = out.body && out.body.nextCursor ? out.body.nextCursor : null;
    }
    renderChatList();
  }
  async function loadChatDetail(m) {
    var key = chatKey(m);
    var detailQ = "/api/admin/chat/message?roomId=" + encodeURIComponent(m.roomId) +
      "&fromAddress=" + encodeURIComponent(m.fromAddress) + "&at=" + m.at;
    var ctxQ = "/api/admin/chat?roomId=" + encodeURIComponent(m.roomId) +
      "&from=" + (m.at - CHAT_CONTEXT_MS) + "&to=" + (m.at + CHAT_CONTEXT_MS) + "&limit=60";
    var res = await Promise.all([api(detailQ), api(ctxQ)]);
    if (openChatKey !== key) return;
    var el = $("apChatDetail");
    if (!el) return;
    var d = res[0].status === 200 && res[0].body ? res[0].body.message : null;
    var ctx = res[1].status === 200 && res[1].body ? (res[1].body.messages || []).slice().reverse() : [];
    var html = "<dl class='ap-kv'>" +
      "<dt>Sent</dt><dd>" + esc(fmtUtc(m.at)) + " in <b>" + esc(m.roomId) + "</b></dd>" +
      "<dt>Shown as</dt><dd>" + esc(m.text || "") + "</dd>";
    if (d && d.textOriginal && d.textOriginal !== m.text) {
      html += "<dt>Typed (before filter)</dt><dd><div class='ap-orig'>" + esc(d.textOriginal) + "</div></dd>";
    }
    if (d) {
      var live = d.audienceLive || [], backlog = d.audienceBacklog || [];
      html += "<dt>Seen by</dt><dd>" + live.length + " live" + (backlog.length ? ", " + backlog.length + " from history on join" : "") +
        (live.length ? "<div class='ap-audience' style='margin-top:4px'>" + live.slice(0, 16).map(function (w) {
          return "<a href='" + esc(profileHref(w)) + "' title='" + esc(w) + "'>" + esc(walletShort(w)) + "</a>";
        }).join("") + (live.length > 16 ? "<span class='ap-mod__desc'>+" + (live.length - 16) + " more</span>" : "") + "</div>" : "") +
        "</dd>";
    } else {
      html += "<dt>Seen by</dt><dd class='ap-mod__desc'>Details not found in the event log.</dd>";
    }
    html += "</dl>";
    var me = String(player.wallet).replace(/ /g, "").toUpperCase();
    html += "<div><div class='ap-mod__desc' style='margin-bottom:6px'>Conversation in " + esc(m.roomId) + " (5 min either side)</div>";
    if (!ctx.length) {
      html += "<p class='ps-empty'>No other messages around it.</p>";
    } else {
      html += "<ol class='ap-ctx'>" + ctx.map(function (c) {
        var from = String(c.fromAddress).replace(/ /g, "").toUpperCase();
        var isMe = from === me;
        var cls = chatKey(c) === key ? "is-clicked" : isMe ? "is-target" : "";
        var name = c.displayName || walletShort(c.fromAddress);
        var who = isMe ? esc(name) : "<a href='" + esc(profileHref(c.fromAddress)) + "' title='" + esc(c.fromAddress) + "'>" + esc(name) + "</a>";
        return "<li class='" + cls + "'><span class='ap-chat__time'>" + esc(fmtClock(c.at)) + "</span><span class='who'>" + who +
          "</span><span class='msg'>" + esc(c.text || "") + (c.hasOriginal ? " <span class='ap-chip-filtered'>filtered</span>" : "") + "</span></li>";
      }).join("") + "</ol>";
    }
    html += "</div><div class='ap-mod__actions' style='justify-content:flex-start'>" +
      "<button type='button' class='ps-btn ps-btn--sm' id='apCopyMsg'>Copy message</button>" +
      (player.moderation && player.moderation.channelMuted ? "" : "<button type='button' class='ps-btn ps-btn--sm ps-btn--danger' id='apMuteFromChat'>Mute this player\\u2026</button>") +
      "</div>";
    el.innerHTML = html;
    $("apCopyMsg").addEventListener("click", function () {
      copyText(fmtUtc(m.at) + " [" + m.roomId + "] " + (player.displayName || "") + ": " + (d && d.textOriginal ? d.textOriginal : m.text), this, "Copied");
    });
    var muteBtn = $("apMuteFromChat");
    if (muteBtn) muteBtn.addEventListener("click", function () {
      var openBtn = $("apMod").querySelector("[data-open='mute']");
      $("apMod").scrollIntoView({ behavior: "smooth", block: "start" });
      if (openBtn) openModForm(openBtn);
    });
  }

  /* ---------- Login history ---------- */
  function overlapMs(spans, a, b) {
    var total = 0;
    for (var i = 0; i < (spans || []).length; i++) {
      var s = Math.max(spans[i].startMs, a), e = Math.min(spans[i].endMs, b);
      if (e > s) total += e - s;
    }
    return total;
  }
  function miniStat(label, value) {
    return "<div class='ps-tile'><div class='ps-tile__label'>" + esc(label) + "</div><div class='ps-tile__value' style='font-size:1.05rem'>" + esc(value) + "</div></div>";
  }
  function fmtLuna(luna) { return fmtNim(lunaToNim(luna)) + " NIM"; }
  function renderActivityViz(data, hours) {
    var w0 = Number(data.windowStartMs), w1 = Number(data.windowEndMs), span = Math.max(1, w1 - w0);
    var plotL = 78, plotR = 948, plotW = plotR - plotL;
    function xOf(ts) { return plotL + ((Number(ts) - w0) / span) * plotW; }
    function n2(v) { return (Math.round(v * 100) / 100).toString(); }
    function spanTitle(kind, a, b) { return kind + " " + fmtUtc(a) + " - " + fmtUtc(b) + " (" + fmtSpan(b - a) + ")"; }
    var svg = "<svg viewBox='0 0 960 150' role='img' aria-label='Connected and active time'>" +
      "<text x='4' y='33' fill='#9fb0c7' font-size='11'>Connected</text>" +
      "<text x='4' y='63' fill='#9fb0c7' font-size='11'>Active</text>" +
      "<text x='4' y='90' fill='#9fb0c7' font-size='11'>NIM</text>";
    var steps = hours === 168 ? 7 : 8;
    for (var t = 0; t <= steps; t++) {
      var ts = w0 + (span * t) / steps, x = xOf(ts), d = new Date(ts);
      var label = hours === 168 ? (d.getUTCMonth() + 1) + "/" + d.getUTCDate()
        : String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
      svg += "<line x1='" + n2(x) + "' y1='14' x2='" + n2(x) + "' y2='108' stroke='#283244' stroke-width='1'/>" +
        "<text x='" + n2(x) + "' y='126' fill='#6b7d95' font-size='11' text-anchor='middle'>" + esc(label) + "</text>";
    }
    svg += "<text x='" + plotR + "' y='142' fill='#6b7d95' font-size='11' text-anchor='end'>UTC</text>";
    var connected = data.connected || [], active = data.active || [], earns = data.earns || [];
    connected.forEach(function (c) {
      var cx = xOf(c.startMs), cw = Math.max(1.5, xOf(c.endMs) - cx);
      svg += "<rect x='" + n2(cx) + "' y='18' width='" + n2(cw) + "' height='22' rx='2' fill='#2b5ea7'><title>" + esc(spanTitle("Connected", c.startMs, c.endMs)) + "</title></rect>";
    });
    active.forEach(function (a) {
      var ax = xOf(a.startMs), aw = Math.max(1.5, xOf(a.endMs) - ax);
      svg += "<rect x='" + n2(ax) + "' y='48' width='" + n2(aw) + "' height='22' rx='2' fill='#4ade80'><title>" + esc(spanTitle("Active", a.startMs, a.endMs)) + "</title></rect>";
    });
    earns.forEach(function (e) {
      svg += "<circle cx='" + n2(xOf(e.atMs)) + "' cy='86' r='3.5' fill='#e9b213'><title>" + esc(fmtUtc(e.atMs) + " - " + fmtLuna(e.amountLuna) + " gameplay") + "</title></circle>";
    });
    svg += "<line x1='" + plotL + "' y1='108' x2='" + plotR + "' y2='108' stroke='#2a394f' stroke-width='1'/></svg>";

    var buckets = hours === 168 ? 7 : 24, bucketMs = span / buckets;
    var scale = hours === 168 ? 86400000 : 3600000;
    var bars = "", ticks = "";
    for (var b = 0; b < buckets; b++) {
      var b0 = w0 + b * bucketMs, b1 = b0 + bucketMs;
      var conn = overlapMs(connected, b0, b1), act = overlapMs(active, b0, b1);
      var bd = new Date(b0);
      var blabel = hours === 168 ? (bd.getUTCMonth() + 1) + "/" + bd.getUTCDate() : (b % 3 === 0 ? String(bd.getUTCHours()).padStart(2, "0") : "");
      bars += "<div class='ap-bar' title='" + esc(fmtUtc(b0) + ". Connected " + fmtSpan(conn) + ", active " + fmtSpan(act)) + "'>" +
        "<div class='ap-bar-conn' style='height:" + Math.min(100, (conn / scale) * 100).toFixed(2) + "%'></div>" +
        "<div class='ap-bar-act' style='height:" + Math.min(100, (act / scale) * 100).toFixed(2) + "%'></div></div>";
      ticks += "<span>" + esc(blabel) + "</span>";
    }
    var grid = "grid-template-columns:repeat(" + buckets + ",minmax(0,1fr))";
    var share = data.connectedMs > 0 ? Math.round((Number(data.activeMs) * 100) / Number(data.connectedMs)) : 0;
    var idleMin = Math.max(1, Math.round(Number(data.idleCapMs || 300000) / 60000));
    var sessions = data.sessions || [];
    var table = !sessions.length ? "<p class='ps-empty' style='margin-top:10px'>No sessions in this window.</p>"
      : "<div class='ap-table-wrap'><table class='ap-table'><thead><tr><th>Started (UTC)</th><th>Ended</th><th>Connected</th><th>Active</th><th>Gameplay NIM</th><th>Room</th></tr></thead><tbody>" +
        sessions.map(function (r) {
          var ended = r.endedAt ? fmtUtc(r.endedAt) : (r.closedWithoutSignOut ? "sign-out not recorded" : "still connected");
          return "<tr><td>" + esc(fmtUtc(r.startedAt) + (r.startedAt < w0 ? " (before window)" : "")) + "</td><td>" + esc(ended) + "</td><td>" +
            esc(fmtSpan(r.connectedMs)) + "</td><td>" + esc(fmtSpan(r.activeMs)) + "</td><td>" + esc(fmtLuna(r.nimEarnedLuna)) + "</td><td>" + esc(r.roomId || "-") + "</td></tr>";
        }).join("") + "</tbody></table></div>" +
        (data.sessionsTruncated ? "<p class='ps-note'>Showing the 40 most recent sessions. Totals include every session in the window.</p>" : "");
    return "<div class='ps-tiles' style='grid-template-columns:repeat(auto-fill,minmax(120px,1fr))'>" +
      miniStat("Connected", fmtSpan(data.connectedMs)) + miniStat("Active", fmtSpan(data.activeMs)) +
      miniStat("Active share", share + "%") + miniStat("Sessions", String(data.sessionCount || 0)) +
      miniStat("Longest", fmtSpan(data.longestConnectedMs)) + miniStat("Gameplay NIM", fmtLuna(data.nimEarnedLuna)) + "</div>" +
      "<div class='ps-legend' style='margin:12px 0 4px'><span><i style='background:#2b5ea7'></i>Connected</span>" +
      "<span><i style='background:#4ade80'></i>Active</span><span><i style='background:#e9b213;border-radius:50%'></i>Gameplay NIM</span></div>" +
      "<div class='ap-timeline'>" + svg + "</div>" +
      "<div class='ap-bars' style='" + grid + "'>" + bars + "</div><div class='ap-bar-ticks' style='" + grid + "'>" + ticks + "</div>" +
      "<p class='ps-note'>Each column is one " + (hours === 168 ? "day" : "hour") + ". Active pauses after " + idleMin +
      " minutes with no action (same rule as the hourly Telegram digest). Gameplay NIM is the credited earn, not the later chain send.</p>" + table;
  }
  function renderLoginShell() {
    var el = $("apLogin");
    el.innerHTML = "<div class='ap-head'><h2 id='apLoginH'>Login history " + adminTag() + "</h2>" +
      "<div class='ap-seg' role='group' aria-label='Window'>" +
      "<button type='button' data-hours='24' aria-pressed='" + (activityHours === 24) + "'>24 hours</button>" +
      "<button type='button' data-hours='168' aria-pressed='" + (activityHours === 168) + "'>7 days</button></div></div>" +
      "<div id='apLifespan'></div><div id='apLoginViz'></div>";
    el.querySelectorAll("[data-hours]").forEach(function (b) {
      b.addEventListener("click", function () {
        activityHours = Number(b.getAttribute("data-hours"));
        el.querySelectorAll("[data-hours]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
        void loadActivity();
      });
    });
  }
  async function loadActivity() {
    var viz = $("apLoginViz");
    if (!viz || !player) return;
    viz.innerHTML = "<p class='ps-empty'><span class='ap-spin'></span>Loading login history\\u2026</p>";
    var hours = activityHours;
    var out = await api("/api/admin/player/activity?q=" + encodeURIComponent(player.wallet) + "&hours=" + hours);
    if (hours !== activityHours) return;
    viz = $("apLoginViz");
    if (!viz) return;
    if (out.status !== 200 || !out.body || !out.body.activity) {
      viz.innerHTML = "<p class='ps-empty' style='color:var(--ps-bad)'>" + esc(out.status === 503
        ? "Login history needs the Analytics Service. The rest of this page is unaffected."
        : "Could not load login history.") + "</p>";
      return;
    }
    viz.innerHTML = renderActivityViz(out.body.activity, hours);
  }

  /* ---------- Lifespan (all retained logs) ---------- */
  function lifeBand(score) {
    if (score >= 70) return { word: "high", color: "var(--ps-bad)" };
    if (score >= 40) return { word: "medium", color: "#fbbf24" };
    return { word: "low", color: "var(--ps-good)" };
  }
  function renderLifespan(l) {
    if (!l.daysActive) return "<p class='ps-empty'>No sign-ins in the retained logs" + (l.dataStart ? " (since " + esc(l.dataStart) + ")" : "") + ".</p>";
    var band = lifeBand(l.shortStay);
    var word = l.settled ? band.word : "too early";
    var sub = l.isShortStay ? "one visit, not back"
      : !l.settled ? "first seen under " + l.settleDays + " days ago" : "";
    return "<div class='ap-life'><div class='ap-life__score' title='Higher when a player signed in on few days, was active briefly, only mined, and has not been back.'>" +
      "<span class='ap-life__label'>Short stay (all time)</span>" +
      "<span class='ap-life__num' style='color:" + band.color + "'>" + esc(String(l.shortStay)) + "%<small>" + esc(word) + "</small></span>" +
      "<span class='ap-meter'><i style='width:" + Math.max(2, Math.min(100, l.shortStay)) + "%;background:" + band.color + "'></i></span>" +
      (sub ? "<span class='ap-mod__desc'>" + esc(sub) + "</span>" : "") + "</div>" +
      "<div class='ps-tiles' style='grid-template-columns:repeat(auto-fill,minmax(110px,1fr))'>" +
      miniStat("First seen", l.firstSeen || "-") + miniStat("Last seen", l.lastSeen || "-") +
      miniStat("Days active", String(l.daysActive)) + miniStat("Active, all time", fmtSpan(l.activeMs)) +
      miniStat("Sessions", String(l.sessions)) + miniStat("Blocks mined", String(l.blocksMined)) +
      miniStat("Chats / builds", l.chats + " / " + l.buildActions) + miniStat("NIM sent", l.payoutNim.replace(/\\.?0+$/, "")) +
      "</div></div>";
  }
  async function loadLifespan() {
    var el = $("apLifespan");
    if (!el || !player) return;
    var out = await api("/api/admin/player/lifespan?q=" + encodeURIComponent(player.wallet));
    el = $("apLifespan");
    if (!el) return;
    if (out.status !== 200 || !out.body || !out.body.lifespan) { el.innerHTML = ""; return; }
    el.innerHTML = renderLifespan(out.body.lifespan);
  }

  /* ---------- Identity + rooms ---------- */
  function renderIdentity() {
    var el = $("apIdentityRow");
    if (!el || !player) return;
    var act = player.activity || {};
    var lv = act.lastVisit;
    var rooms = player.rooms || [];
    el.innerHTML =
      "<section class='ps-card ps-card--admin'><h2>Identity " + adminTag() + "</h2><dl class='ap-kv'>" +
      "<dt>Wallet</dt><dd class='ap-wallet'>" + esc(player.wallet) + "</dd>" +
      "<dt>Username</dt><dd>" + (player.username ? esc(player.username) : "<span class='ap-mod__desc'>none</span>") + "</dd>" +
      "<dt>Recent names</dt><dd>" + ((player.recentAliases || []).length ? player.recentAliases.map(esc).join(", ") : "-") + "</dd>" +
      "<dt>Country</dt><dd>" + esc(player.country || "-") + "</dd>" +
      "<dt>Profile message</dt><dd>" + (player.profileMessage ? esc(player.profileMessage) : "-") + "</dd>" +
      "<dt>Last visit</dt><dd>" + (lv ? esc(fmtSpan(lv.activeMs) + " active, " + lv.nimEarnedLabel + " sent" + (lv.endedAt ? ", ended " + fmtAgo(lv.endedAt) : "")) : "-") + "</dd>" +
      "<dt>Today (UTC)</dt><dd>" + esc(fmtSpan(act.today && act.today.activeMs) + " active, " + ((act.today && act.today.nimEarnedLabel) || "0 NIM") + " sent") + "</dd>" +
      "</dl></section>" +
      "<section class='ps-card ps-card--admin'><h2>Owned rooms " + adminTag() + "</h2>" +
      (rooms.length ? "<ul class='ps-list'>" + rooms.map(function (r) {
        return "<li><span>" + esc(r.displayName) + "<div class='sub'>" + esc(r.id) + "</div></span><span class='sub'>" +
          (r.isPublic ? "public" : "private") + " &middot; " + esc(String(r.playerCount)) + " online</span></li>";
      }).join("") + "</ul>" : "<p class='ps-empty'>No owned rooms.</p>") +
      "</section>";
  }

  /* ---------- Load ---------- */
  async function reloadPlayer() {
    var out = await api("/api/admin/player?q=" + encodeURIComponent(player.wallet));
    if (out.status === 200 && out.body && out.body.player) player = out.body.player;
  }
  function gate(msg) {
    $("wrap").innerHTML = "<div class='ms-auth-gate ms-auth-gate--standalone'><div class='ms-auth-gate-msg'>" + esc(msg) + "</div></div>";
  }
  async function boot() {
    token = readAuthToken();
    if (!token) { gate("You must be signed in."); return; }
    var key = profileKeyFromPath();
    if (!key) { gate("Missing player in URL. Open a player from the moderation lists."); return; }
    var pOut = api("/api/admin/player?q=" + encodeURIComponent(key));
    var sOut = api("/api/admin/player/stats?q=" + encodeURIComponent(key));
    var out = await pOut;
    if (out.status === 401 || out.status === 403) { gate("System admin wallet required."); return; }
    if (out.status === 404) { gate("No player found for " + key + "."); return; }
    if (out.status !== 200 || !out.body || !out.body.player) { gate("Failed to load player."); return; }
    player = out.body.player;
    if (player.profilePath && location.pathname !== player.profilePath && player.username) {
      try { history.replaceState(null, "", player.profilePath); } catch (e) { /* ignore */ }
    }
    renderSkeleton();
    renderHero();
    renderModeration();
    renderChatShell();
    renderLoginShell();
    renderIdentity();
    void loadChat(true);
    void loadActivity();
    void loadLifespan();
    var st = await sOut;
    if (st.status === 200 && st.body && st.body.stats) stats = st.body.stats;
    else statsError = "Could not load stats (HTTP " + st.status + ").";
    renderHero();
    renderStatsSections();
  }
  boot();
})();
  `;
}
