import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminPlayerLinkClientJs, adminPlayerLinkCss } from "./adminPlayerLinkSnippet.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";
import { CHAT_SUBSTITUTION_MAX_LEN } from "./chatSubstitutionStore.js";

/**
 * HTML shell for `/admin/chat`: a moderation console over room chat and
 * whispers. One `/api/admin/chat` call renders the first view (lines, facets,
 * names and mute state); the inspector loads context per line on demand.
 */
export function adminChatPageHtml(): string {
  const lineMax = CHAT_SUBSTITUTION_MAX_LEN;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Chat - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminPlayerLinkCss()}
    html { scrollbar-gutter: stable; color-scheme: dark; }
    .cm { --cm-line: #1d2939; --cm-panel: #111925; --cm-input: #0b121c; --cm-warn: #fbbf24;
      --cm-danger: #f87171; --cm-danger-bg: rgba(248, 113, 113, 0.1); --cm-whisper: #c4b5fd; --cm-ok: #4ade80; }
    .cm[hidden], .cm [hidden] { display: none !important; }
    .cm-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; flex-wrap: wrap; margin: 0 0 0.9rem; }
    .cm-head h1 { margin: 0; font-size: 1.5rem; letter-spacing: -0.02em; color: var(--ms-text); }
    .cm-summary { margin: 0.2rem 0 0; color: var(--ms-muted-bright); font-size: 0.86rem; font-variant-numeric: tabular-nums; }
    .cm-head-actions { display: flex; gap: 0.45rem; align-items: center; }
    .cm-btn { display: inline-flex; align-items: center; gap: 0.35rem; background: var(--ms-surface-raised); color: var(--ms-text);
      border: 1px solid var(--ms-border); border-radius: 8px; padding: 0.4rem 0.7rem; font: inherit; font-size: 0.82rem;
      cursor: pointer; text-decoration: none; line-height: 1.2; white-space: nowrap; }
    .cm-btn:hover { border-color: var(--ms-accent-hover-border); }
    .cm-btn:focus-visible, .cm input:focus-visible, .cm select:focus-visible, .cm-row:focus-visible, .cm-seg button:focus-visible {
      outline: 2px solid var(--ms-link); outline-offset: 1px; }
    .cm-btn--primary { background: var(--ms-accent); border-color: var(--ms-accent-hover-border); color: #fff; }
    .cm-btn--danger { color: var(--cm-danger); border-color: #5a2a2a; background: var(--cm-danger-bg); }
    .cm-btn--danger:hover { border-color: var(--cm-danger); }
    .cm-btn--ghost { background: transparent; }
    .cm-btn--sm { padding: 0.28rem 0.55rem; font-size: 0.76rem; }
    .cm-btn[disabled] { opacity: 0.55; cursor: default; }
    .cm-live { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.82rem; color: var(--ms-muted-bright);
      border: 1px solid var(--ms-border); border-radius: 999px; padding: 0.35rem 0.75rem 0.35rem 0.6rem; cursor: pointer; user-select: none; }
    .cm-live input { position: absolute; opacity: 0; pointer-events: none; }
    .cm-live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ms-muted); }
    .cm-live.is-on { color: var(--ms-text); border-color: rgba(74, 222, 128, 0.45); }
    .cm-live.is-on .cm-live-dot { background: var(--cm-ok); box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.6); animation: cmPulse 1.8s infinite; }
    @keyframes cmPulse { 70% { box-shadow: 0 0 0 7px rgba(74, 222, 128, 0); } 100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0); } }

    .cm-toolbar { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; padding: 0.6rem; margin-bottom: 0.8rem;
      background: var(--cm-panel); border: 1px solid var(--cm-line); border-radius: 12px; }
    .cm-seg { display: inline-flex; background: var(--cm-input); border: 1px solid var(--ms-border); border-radius: 9px; padding: 2px; }
    .cm-seg button { background: transparent; border: 0; color: var(--ms-muted-bright); font: inherit; font-size: 0.8rem;
      padding: 0.3rem 0.65rem; border-radius: 7px; cursor: pointer; white-space: nowrap; }
    .cm-seg button:hover { color: var(--ms-text); }
    .cm-seg button[aria-pressed="true"] { background: var(--ms-surface-raised); color: var(--ms-text); box-shadow: inset 0 0 0 1px var(--ms-border-soft); }
    .cm-field { position: relative; display: inline-flex; align-items: center; }
    .cm input[type="search"], .cm input[type="text"], .cm select {
      background: var(--cm-input); color: var(--ms-text); border: 1px solid var(--ms-border); border-radius: 8px;
      padding: 0.4rem 0.6rem; font: inherit; font-size: 0.82rem; min-width: 0; }
    .cm-search { flex: 1 1 14rem; }
    .cm-search input { width: 100%; padding-right: 1.9rem; }
    .cm-kbd { position: absolute; right: 0.45rem; font-size: 0.68rem; color: var(--ms-muted); border: 1px solid var(--ms-border);
      border-radius: 4px; padding: 0 0.3rem; pointer-events: none; }
    .cm-search input:focus + .cm-kbd, .cm-search input:not(:placeholder-shown) + .cm-kbd { display: none; }
    .cm #fRoom { max-width: 13rem; }
    .cm #fUser { width: 12rem; }
    .cm-chip { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.8rem; color: var(--ms-muted-bright);
      border: 1px solid var(--ms-border); border-radius: 999px; padding: 0.32rem 0.7rem; cursor: pointer; user-select: none; }
    .cm-chip input { accent-color: var(--cm-warn); margin: 0; }
    .cm-chip:has(input:checked) { color: var(--cm-warn); border-color: rgba(251, 191, 36, 0.45); }
    .cm-clear { margin-left: auto; }

    .cm-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 400px); gap: 0.8rem; align-items: start; }
    .cm-feed { background: var(--cm-panel); border: 1px solid var(--cm-line); border-radius: 12px; overflow: hidden; }
    .cm-day { position: sticky; top: 0; z-index: 1; padding: 0.4rem 0.85rem; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.06em;
      text-transform: uppercase; color: var(--ms-muted-bright); background: rgba(17, 25, 37, 0.94); backdrop-filter: blur(4px);
      border-bottom: 1px solid var(--cm-line); }
    .cm-row { display: grid; grid-template-columns: 3.2rem minmax(0, 1fr); gap: 0.6rem; padding: 0.5rem 0.85rem; cursor: pointer;
      border-bottom: 1px solid var(--cm-line); border-left: 3px solid transparent; }
    .cm-row:hover { background: rgba(43, 94, 167, 0.08); }
    .cm-row.is-selected { background: rgba(43, 94, 167, 0.18); border-left-color: var(--ms-link); }
    .cm-row.is-muted .cm-row-text { opacity: 0.7; }
    .cm-row.is-new { animation: cmNew 2.4s ease-out; }
    @keyframes cmNew { from { background: rgba(74, 222, 128, 0.16); } to { background: transparent; } }
    .cm-row time { color: var(--ms-muted); font-size: 0.76rem; font-variant-numeric: tabular-nums; padding-top: 0.1rem; }
    .cm-row-meta { display: flex; align-items: baseline; flex-wrap: wrap; gap: 0.25rem 0.45rem; font-size: 0.78rem; }
    .cm-name { color: #93c5fd; font-weight: 600; }
    .cm-arrow { color: var(--cm-whisper); }
    .cm-room { color: var(--ms-muted); }
    .cm-row-text { margin-top: 0.12rem; color: var(--ms-text); font-size: 0.9rem; line-height: 1.4; white-space: pre-wrap; overflow-wrap: anywhere; }
    .cm-row-text mark, .cm-ctx-text mark { background: rgba(251, 191, 36, 0.28); color: inherit; border-radius: 2px; padding: 0 1px; }
    .cm-badge { display: inline-block; font-size: 0.66rem; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase;
      border-radius: 4px; padding: 0.05rem 0.32rem; line-height: 1.35; }
    .cm-badge--muted { color: var(--cm-danger); background: var(--cm-danger-bg); }
    .cm-badge--filtered { color: var(--cm-warn); background: rgba(251, 191, 36, 0.12); }
    .cm-badge--whisper { color: var(--cm-whisper); background: rgba(196, 181, 253, 0.12); }
    .cm-feed-foot { display: flex; align-items: center; justify-content: center; gap: 0.6rem; padding: 0.7rem; min-height: 1.2rem;
      color: var(--ms-muted-bright); font-size: 0.82rem; }
    .cm-empty { padding: 2.5rem 1rem; text-align: center; color: var(--ms-muted-bright); font-size: 0.88rem; }
    .cm-skel { height: 3.1rem; margin: 0.45rem 0.85rem; border-radius: 8px;
      background: linear-gradient(90deg, #131d2b 25%, #1a2638 50%, #131d2b 75%); background-size: 200% 100%; animation: cmShimmer 1.2s infinite; }
    @keyframes cmShimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
    .err { color: var(--cm-danger); }

    .cm-inspector { position: sticky; top: 0.8rem; max-height: calc(100vh - 1.6rem); overflow: auto; background: var(--cm-panel);
      border: 1px solid var(--cm-line); border-radius: 12px; }
    .cm-insp-sec { padding: 0.8rem 0.9rem; border-bottom: 1px solid var(--cm-line); }
    .cm-insp-sec:last-child { border-bottom: 0; }
    .cm-insp-title { margin: 0 0 0.55rem; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: var(--ms-muted-bright);
      display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .cm-insp-close { display: none; }
    .cm-person { display: flex; align-items: center; gap: 0.65rem; }
    .cm-avatar { flex: 0 0 auto; width: 2.4rem; height: 2.4rem; border-radius: 50%; display: grid; place-items: center; font-weight: 700;
      color: #0b121c; font-size: 1rem; }
    .cm-person-name { font-size: 1rem; font-weight: 700; }
    .cm-person-name a { color: var(--ms-text); text-decoration: none; }
    .cm-person-name a:hover { text-decoration: underline; }
    .cm-wallet { display: inline-flex; align-items: center; gap: 0.3rem; color: var(--ms-muted); font-size: 0.74rem; font-family: ui-monospace, monospace; }
    .cm-copy { background: none; border: 0; color: var(--ms-muted-bright); cursor: pointer; padding: 0 0.15rem; font-size: 0.74rem; }
    .cm-copy:hover { color: var(--ms-text); }
    .cm-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-top: 0.7rem; }
    .cm-msg { font-size: 0.95rem; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--ms-text); }
    .cm-orig { margin-top: 0.55rem; padding: 0.5rem 0.6rem; border-radius: 8px; background: var(--cm-danger-bg); border: 1px solid #4a2424; }
    .cm-orig-label { font-size: 0.68rem; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; color: var(--cm-danger); }
    .cm-orig-text { margin-top: 0.15rem; white-space: pre-wrap; overflow-wrap: anywhere; color: #fecaca; font-size: 0.88rem; }
    .cm-msg-meta { margin-top: 0.5rem; color: var(--ms-muted); font-size: 0.76rem; display: flex; flex-wrap: wrap; gap: 0.2rem 0.6rem; }
    .cm-ctx { display: flex; flex-direction: column; gap: 1px; margin: 0 -0.4rem; }
    .cm-ctx-line { display: grid; grid-template-columns: 2.9rem minmax(0, 1fr); gap: 0.45rem; padding: 0.28rem 0.4rem; border-radius: 6px;
      font-size: 0.8rem; cursor: pointer; }
    .cm-ctx-line:hover { background: rgba(43, 94, 167, 0.1); }
    .cm-ctx-line.is-focus { background: rgba(43, 94, 167, 0.22); box-shadow: inset 2px 0 0 var(--ms-link); }
    .cm-ctx-line time { color: var(--ms-muted); font-variant-numeric: tabular-nums; font-size: 0.72rem; padding-top: 0.08rem; }
    .cm-ctx-text { overflow-wrap: anywhere; color: #c9d4e3; }
    .cm-ctx-text b { color: #93c5fd; font-weight: 600; }
    .cm-aud summary { cursor: pointer; font-size: 0.82rem; color: var(--ms-text); padding: 0.15rem 0; }
    .cm-aud summary span { color: var(--ms-muted); }
    .cm-aud ul { list-style: none; margin: 0.3rem 0 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.3rem 0.6rem; font-size: 0.78rem; }
    .cm-rank { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    .cm-rank li { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.32rem 0.5rem;
      border-radius: 6px; cursor: pointer; font-size: 0.82rem; overflow: hidden; }
    .cm-rank li:hover { background: rgba(43, 94, 167, 0.12); }
    .cm-rank-bar { position: absolute; inset: 0 auto 0 0; background: rgba(43, 94, 167, 0.14); z-index: 0; border-radius: 6px; }
    .cm-rank li > span { position: relative; z-index: 1; display: inline-flex; gap: 0.4rem; align-items: center; min-width: 0; }
    .cm-rank-n { color: var(--ms-muted-bright); font-variant-numeric: tabular-nums; }
    .cm-hint { color: var(--ms-muted); font-size: 0.78rem; line-height: 1.45; margin: 0.4rem 0 0; }
    .cm-keys { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 0.6rem; font-size: 0.76rem; color: var(--ms-muted-bright); }
    .cm-keys kbd { font: inherit; font-size: 0.7rem; border: 1px solid var(--ms-border); border-radius: 4px; padding: 0 0.32rem; color: var(--ms-text); justify-self: start; }

    .cm-subs { margin-top: 0.9rem; background: var(--cm-panel); border: 1px solid var(--cm-line); border-radius: 12px; }
    .cm-subs > summary { cursor: pointer; padding: 0.75rem 0.9rem; font-weight: 600; font-size: 0.9rem; color: var(--ms-text); list-style: none;
      display: flex; align-items: center; gap: 0.5rem; }
    .cm-subs > summary::-webkit-details-marker { display: none; }
    .cm-subs > summary::before { content: "▸"; color: var(--ms-muted); transition: transform 0.15s; }
    .cm-subs[open] > summary::before { transform: rotate(90deg); }
    .cm-subs-count { color: var(--ms-muted); font-weight: 400; font-size: 0.8rem; }
    .cm-subs-body { padding: 0 0.9rem 0.9rem; }
    .cm-sub-table { width: 100%; border-collapse: collapse; font-size: 0.82rem; margin: 0.5rem 0; }
    .cm-sub-table th { text-align: left; color: var(--ms-muted-bright); font-weight: 600; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; padding: 0.35rem 0.4rem; }
    .cm-sub-table td { padding: 0.3rem 0.4rem; border-top: 1px solid var(--cm-line); vertical-align: middle; }
    .cm-sub-table input[type="text"] { width: 100%; box-sizing: border-box; }
    .cm-sub-table td:last-child { white-space: nowrap; text-align: right; }
    .cm-sub-add { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; }
    .cm-sub-add input[type="text"] { flex: 1 1 12rem; }
    .cm-sub-status { min-height: 1rem; font-size: 0.78rem; color: var(--ms-muted-bright); margin-top: 0.35rem; }

    .cm-toast { position: fixed; left: 50%; bottom: 1.2rem; transform: translateX(-50%) translateY(150%); transition: transform 0.2s ease;
      background: #1b2636; border: 1px solid var(--ms-border-soft); color: var(--ms-text); border-radius: 10px; padding: 0.55rem 0.6rem 0.55rem 0.9rem;
      display: flex; align-items: center; gap: 0.8rem; font-size: 0.85rem; box-shadow: 0 12px 30px rgba(0,0,0,0.4); z-index: 50; max-width: calc(100vw - 2rem); }
    .cm-toast.is-shown { transform: translateX(-50%) translateY(0); }
    .cm-toast.is-err { border-color: #5a2a2a; }

    @media (max-width: 920px) {
      .cm-grid { grid-template-columns: minmax(0, 1fr); }
      .cm-inspector { position: fixed; inset: auto 0 0 0; top: auto; max-height: 78vh; border-radius: 14px 14px 0 0; z-index: 40;
        transform: translateY(105%); transition: transform 0.22s ease; box-shadow: 0 -12px 40px rgba(0,0,0,0.5); }
      .cm-inspector.is-open { transform: translateY(0); }
      .cm-insp-close { display: inline-flex; }
      .cm-insp-overview { display: none; }
      .cm-clear { margin-left: 0; }
      .cm-search { flex-basis: 100%; }
    }
    @media (prefers-reduced-motion: reduce) {
      .cm *, .cm-toast { animation: none !important; transition: none !important; }
    }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("chat")}
  <div id="gate"></div>
  <main class="cm" id="cm" hidden>
    <header class="cm-head">
      <div>
        <h1>Chat</h1>
        <p class="cm-summary" id="summary">&nbsp;</p>
      </div>
      <div class="cm-head-actions">
        <label class="cm-live" id="liveLabel" title="Check for new lines every 10 seconds">
          <input type="checkbox" id="live"/><span class="cm-live-dot"></span>Live
        </label>
        <button type="button" class="cm-btn" id="refresh" title="Refresh (r)">Refresh</button>
      </div>
    </header>

    <div class="cm-toolbar" role="search">
      <div class="cm-seg" id="fKind" role="group" aria-label="Kind">
        <button type="button" data-v="chat" aria-pressed="true">Room chat</button>
        <button type="button" data-v="whisper" aria-pressed="false">Whispers</button>
        <button type="button" data-v="all" aria-pressed="false">All</button>
      </div>
      <div class="cm-seg" id="fDays" role="group" aria-label="Window">
        <button type="button" data-v="1" aria-pressed="false">24h</button>
        <button type="button" data-v="7" aria-pressed="true">7d</button>
        <button type="button" data-v="30" aria-pressed="false">30d</button>
      </div>
      <label class="cm-field cm-search">
        <input type="search" id="fQ" placeholder="Search messages" aria-label="Search messages" maxlength="200" autocomplete="off"/>
        <span class="cm-kbd">/</span>
      </label>
      <select id="fRoom" aria-label="Room"><option value="">All rooms</option></select>
      <input type="text" id="fUser" list="fUserList" placeholder="User or wallet" aria-label="User" autocomplete="off" spellcheck="false"/>
      <datalist id="fUserList"></datalist>
      <label class="cm-chip" title="Lines the profanity filter or a substitution rewrote"><input type="checkbox" id="fFiltered"/>Filtered only</label>
      <button type="button" class="cm-btn cm-btn--ghost cm-btn--sm cm-clear" id="fClear" hidden>Clear filters</button>
    </div>

    <div class="cm-grid">
      <section class="cm-feed" aria-label="Messages">
        <div id="feed" role="listbox" aria-label="Chat lines"></div>
        <div class="cm-feed-foot">
          <span id="feedStatus"></span>
          <button type="button" class="cm-btn cm-btn--sm" id="more" hidden>Load more</button>
        </div>
      </section>
      <aside class="cm-inspector" id="inspector" aria-label="Details"></aside>
    </div>

    <details class="cm-subs" id="subs">
      <summary>Chat substitutions <span class="cm-subs-count" id="subsCount"></span></summary>
      <div class="cm-subs-body">
        <p class="cm-hint">If a public chat line equals the trigger exactly, the room (including the speaker) sees the replacement instead. Whispers are not rewritten. Changes apply on the next message.</p>
        <table class="cm-sub-table">
          <thead><tr><th>Trigger</th><th>Replacement</th><th>On</th><th></th></tr></thead>
          <tbody id="subRows"></tbody>
        </table>
        <div class="cm-sub-add">
          <input type="text" id="subTrigger" maxlength="${lineMax}" placeholder="Trigger (exact line)"/>
          <input type="text" id="subReplacement" maxlength="${lineMax}" placeholder="Replacement"/>
          <button type="button" class="cm-btn cm-btn--primary" id="subAdd">Add</button>
        </div>
        <div class="cm-sub-status" id="subStatus"></div>
      </div>
    </details>
  </main>
  <div class="cm-toast" id="toast" role="status" aria-live="polite"></div>
  <script>
(function () {
  var AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];
  var LIVE_MS = 10000;
  var PAGE = 60;
  var token = "";
  var S = {
    kind: "chat", days: 7, room: "", user: "", q: "", filtered: false,
    messages: [], cursor: null, window: null, total: 0,
    people: {}, roomNames: {}, facets: { rooms: [], senders: [] },
    selected: -1, detail: null, reqId: 0, liveTimer: null, loading: false
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  var escHtml = esc;
  ${adminPlayerLinkClientJs()}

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
  function postModeration(action, target, extra) {
    return api("/api/admin/moderation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ action: action, target: target }, extra || {}))
    });
  }

  // ---- formatting ------------------------------------------------------
  function pad(n) { return n < 10 ? "0" + n : String(n); }
  function fmtClock(at) { var d = new Date(at); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fmtFull(at) {
    var d = new Date(at);
    return d.toLocaleString([], { dateStyle: "medium", timeStyle: "medium" });
  }
  function fmtUtc(at) { return new Date(at).toISOString().replace("T", " ").slice(0, 19) + " UTC"; }
  function dayLabel(at) {
    var d = new Date(at); d.setHours(0, 0, 0, 0);
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var diff = Math.round((today - d) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" });
  }
  function fmtAgo(at) {
    var s = Math.max(0, Math.round((Date.now() - at) / 1000));
    if (s < 60) return "just now";
    var m = Math.round(s / 60); if (m < 60) return m + "m ago";
    var h = Math.round(m / 60); if (h < 48) return h + "h ago";
    return Math.round(h / 24) + "d ago";
  }
  function num(n) { return Number(n || 0).toLocaleString(); }
  function hl(text) {
    var t = String(text || "");
    var q = S.q.trim();
    if (!q) return esc(t);
    var lower = t.toLowerCase(), needle = q.toLowerCase(), out = "", i = 0, j;
    while ((j = lower.indexOf(needle, i)) >= 0) {
      out += esc(t.slice(i, j)) + "<mark>" + esc(t.slice(j, j + needle.length)) + "</mark>";
      i = j + needle.length;
    }
    return out + esc(t.slice(i));
  }
  function person(w) {
    var p = S.people[w];
    return p || { name: adminWalletShort(w), username: null, profilePath: adminProfileHref(w, null), muted: false, mutedAt: null };
  }
  var logNames = {};
  function rememberNames(m) {
    if (m.displayName) logNames[m.fromAddress] = m.displayName;
    if (m.toAddress && m.toName) logNames[m.toAddress] = m.toName;
  }
  function nameOf(w, fallback) {
    var p = S.people[w];
    return (p && p.username) || fallback || logNames[w] || (p && p.name) || adminWalletShort(w);
  }
  function roomName(id) { return S.roomNames[id] || id; }
  function hue(w) { var h = 0; for (var i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) % 360; return h; }
  function avatarHtml(w, label) {
    var ch = String(label || "?").replace(/^NQ/i, "").charAt(0).toUpperCase() || "?";
    return "<span class='cm-avatar' style='background:hsl(" + hue(w) + " 70% 72%)' aria-hidden='true'>" + esc(ch) + "</span>";
  }
  function keyOf(m) { return m.kind + "|" + m.roomId + "|" + m.fromAddress + "|" + m.at; }

  // ---- toast -----------------------------------------------------------
  var toastTimer = null;
  function toast(msg, opts) {
    opts = opts || {};
    var el = $("toast");
    el.className = "cm-toast is-shown" + (opts.err ? " is-err" : "");
    el.innerHTML = "<span>" + esc(msg) + "</span>" + (opts.undo ? "<button type='button' class='cm-btn cm-btn--sm' id='toastUndo'>Undo</button>" : "");
    if (opts.undo) $("toastUndo").addEventListener("click", function () { hideToast(); opts.undo(); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, opts.undo ? 6000 : 2800);
  }
  function hideToast() { $("toast").className = "cm-toast"; }

  // ---- URL state -------------------------------------------------------
  function readUrl() {
    var q = new URLSearchParams(location.search);
    var k = q.get("kind");
    if (k === "whisper" || k === "all") S.kind = k;
    var d = Number(q.get("days"));
    if (d === 1 || d === 7 || d === 30) S.days = d;
    S.room = String(q.get("room") || q.get("roomId") || "").trim();
    S.user = String(q.get("user") || q.get("wallet") || "").trim();
    S.q = String(q.get("q") || "").trim();
    S.filtered = q.get("filtered") === "1";
  }
  function writeUrl() {
    var q = new URLSearchParams();
    if (S.kind !== "chat") q.set("kind", S.kind);
    if (S.days !== 7) q.set("days", String(S.days));
    if (S.room) q.set("room", S.room);
    if (S.user) q.set("user", S.user);
    if (S.q) q.set("q", S.q);
    if (S.filtered) q.set("filtered", "1");
    var s = q.toString();
    history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
  }
  function hasFilters() { return !!(S.room || S.user || S.q || S.filtered || S.kind !== "chat" || S.days !== 7); }

  function syncControls() {
    Array.prototype.forEach.call($("fKind").querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-v") === S.kind));
    });
    Array.prototype.forEach.call($("fDays").querySelectorAll("button"), function (b) {
      b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-v")) === S.days));
    });
    if (document.activeElement !== $("fQ")) $("fQ").value = S.q;
    if (document.activeElement !== $("fUser")) $("fUser").value = S.user;
    $("fFiltered").checked = S.filtered;
    $("fClear").hidden = !hasFilters();
  }

  // ---- query -----------------------------------------------------------
  function queryParams(extra) {
    var q = new URLSearchParams({ kind: S.kind, limit: String(PAGE) });
    var win = S.window;
    if (extra && extra.page && win) { q.set("from", String(win.from)); q.set("to", String(win.to)); }
    else { var to = Date.now(); q.set("from", String(to - S.days * 86400000)); q.set("to", String(to)); }
    if (S.room) q.set("roomId", S.room);
    if (S.user) q.set("user", S.user);
    if (S.q) q.set("q", S.q);
    if (S.filtered) q.set("filtered", "1");
    if (extra) Object.keys(extra).forEach(function (k) { if (k !== "page") q.set(k, String(extra[k])); });
    return q;
  }

  function mergePeople(p) { if (p) Object.keys(p).forEach(function (w) { S.people[w] = p[w]; }); }

  function search() {
    var id = ++S.reqId;
    S.loading = true;
    writeUrl();
    syncControls();
    if (!S.messages.length) $("feed").innerHTML = skeleton();
    $("feed").style.opacity = S.messages.length ? "0.55" : "";
    $("feedStatus").textContent = "";
    $("more").hidden = true;
    return api("/api/admin/chat?" + queryParams()).then(function (out) {
      if (id !== S.reqId) return;
      S.loading = false;
      $("feed").style.opacity = "";
      if (out.status === 401) { showGate("Your session expired. Sign in again."); return; }
      if (out.status === 403) { showGate("Forbidden: server admin wallet only."); return; }
      if (out.status === 400 && out.body.error === "user_not_found") {
        S.messages = []; S.total = 0; S.cursor = null; S.facets = { rooms: [], senders: [] };
        renderFeed(); renderSummary();
        $("feed").innerHTML = "<div class='cm-empty'>No player matches <strong>" + esc(S.user) + "</strong>. Use a username or a full wallet address.</div>";
        return;
      }
      if (out.status !== 200) throw new Error(String(out.status));
      var b = out.body;
      mergePeople(b.people);
      S.roomNames = b.roomNames || S.roomNames;
      S.messages = b.messages || [];
      S.cursor = b.nextCursor || null;
      S.window = b.window || null;
      S.total = b.total || 0;
      S.facets = b.facets || { rooms: [], senders: [] };
      S.facets.senders.forEach(function (f) { if (f.displayName) logNames[f.wallet] = f.displayName; });
      S.messages.forEach(rememberNames);
      S.selected = -1;
      S.detail = null;
      renderFacetControls();
      renderFeed();
      renderSummary();
      renderInspector();
    }).catch(function () {
      if (id !== S.reqId) return;
      S.loading = false;
      $("feed").style.opacity = "";
      $("feed").innerHTML = "<div class='cm-empty err'>Could not load chat. <button type='button' class='cm-btn cm-btn--sm' id='retry'>Retry</button></div>";
      $("retry").addEventListener("click", search);
    });
  }

  function loadMore() {
    if (!S.cursor) return;
    var btn = $("more");
    btn.disabled = true; btn.textContent = "Loading…";
    var id = S.reqId;
    api("/api/admin/chat?" + queryParams({ page: true, cursor: S.cursor })).then(function (out) {
      if (id !== S.reqId) return;
      if (out.status !== 200) throw new Error(String(out.status));
      mergePeople(out.body.people);
      (out.body.messages || []).forEach(rememberNames);
      S.messages = S.messages.concat(out.body.messages || []);
      S.cursor = out.body.nextCursor || null;
      renderFeed();
    }).catch(function () { toast("Could not load more.", { err: true }); })
      .then(function () { btn.disabled = false; btn.textContent = "Load more"; });
  }

  function pollLive() {
    if (S.loading || document.hidden) return;
    var newest = S.messages.length ? S.messages[0].at : Date.now() - S.days * 86400000;
    var id = S.reqId;
    var q = queryParams({ limit: 200 });
    q.set("from", String(newest));
    api("/api/admin/chat?" + q).then(function (out) {
      if (id !== S.reqId || out.status !== 200) return;
      mergePeople(out.body.people);
      var have = {};
      S.messages.slice(0, 400).forEach(function (m) { have[keyOf(m)] = true; });
      var fresh = (out.body.messages || []).filter(function (m) { return !have[keyOf(m)]; });
      if (!fresh.length) return;
      fresh.forEach(rememberNames);
      var selKey = S.selected >= 0 ? keyOf(S.messages[S.selected]) : null;
      S.messages = fresh.concat(S.messages);
      S.total += fresh.length;
      if (selKey) S.selected += fresh.length;
      renderFeed(fresh.length);
      renderSummary();
    }).catch(function () {});
  }
  function setLive(on) {
    $("live").checked = on;
    $("liveLabel").classList.toggle("is-on", on);
    clearInterval(S.liveTimer);
    S.liveTimer = on ? setInterval(pollLive, LIVE_MS) : null;
    try { localStorage.setItem("nspace_admin_chat_live", on ? "1" : "0"); } catch (e) {}
    if (on) pollLive();
  }

  // ---- rendering -------------------------------------------------------
  function skeleton() { var h = ""; for (var i = 0; i < 8; i++) h += "<div class='cm-skel'></div>"; return h; }

  function renderSummary() {
    var label = S.kind === "whisper" ? "whispers" : S.kind === "all" ? "lines" : "messages";
    var win = S.days === 1 ? "last 24 hours" : "last " + S.days + " days";
    var parts = [num(S.total) + " " + label, num(S.facets.senders.length) + (S.facets.senders.length >= 60 ? "+" : "") + " senders",
      num(S.facets.rooms.length) + " rooms", win];
    $("summary").textContent = parts.join(" · ");
  }

  function renderFacetControls() {
    var sel = $("fRoom");
    var rooms = S.facets.rooms.slice();
    if (S.room && !rooms.some(function (r) { return r.roomId === S.room; })) rooms.unshift({ roomId: S.room, count: 0 });
    var html = "<option value=''>All rooms</option>";
    rooms.forEach(function (r) {
      html += "<option value='" + esc(r.roomId) + "'" + (r.roomId === S.room ? " selected" : "") + ">" +
        esc(roomName(r.roomId)) + " (" + num(r.count) + ")</option>";
    });
    sel.innerHTML = html;
    var dl = "";
    S.facets.senders.forEach(function (s) {
      var p = person(s.wallet);
      dl += "<option value='" + esc(p.username || s.wallet) + "'>" + esc(nameOf(s.wallet, s.displayName) + " · " + s.count) + "</option>";
    });
    $("fUserList").innerHTML = dl;
  }

  function rowHtml(m, i, isNew) {
    var p = person(m.fromAddress);
    var cls = "cm-row" + (i === S.selected ? " is-selected" : "") + (p.muted ? " is-muted" : "") + (isNew ? " is-new" : "");
    var meta = "<span class='cm-name'>" + esc(nameOf(m.fromAddress, m.displayName)) + "</span>";
    if (m.kind === "whisper") {
      meta += "<span class='cm-arrow'>→ " + esc(m.toAddress ? nameOf(m.toAddress, m.toName) : (m.toName || "?")) + "</span>";
    }
    if (p.muted) meta += "<span class='cm-badge cm-badge--muted'>Muted</span>";
    if (m.kind === "whisper" && S.kind === "all") meta += "<span class='cm-badge cm-badge--whisper'>Whisper</span>";
    if (m.hasOriginal) meta += "<span class='cm-badge cm-badge--filtered'>Filtered</span>";
    if (!S.room) meta += "<span class='cm-room'>" + esc(roomName(m.roomId)) + "</span>";
    return "<div class='" + cls + "' role='option' tabindex='-1' data-i='" + i + "' aria-selected='" + (i === S.selected) + "'>" +
      "<time title='" + esc(fmtFull(m.at) + " · " + fmtUtc(m.at)) + "'>" + fmtClock(m.at) + "</time>" +
      "<div><div class='cm-row-meta'>" + meta + "</div><div class='cm-row-text'>" + hl(m.text) + "</div></div></div>";
  }

  function renderFeed(newCount) {
    var feed = $("feed");
    if (!S.messages.length) {
      feed.innerHTML = "<div class='cm-empty'>" + (hasFilters() ? "Nothing matches these filters." : "No chat in this window.") + "</div>";
    } else {
      var html = "", lastDay = "";
      S.messages.forEach(function (m, i) {
        var d = dayLabel(m.at);
        if (d !== lastDay) { html += "<div class='cm-day'>" + esc(d) + "</div>"; lastDay = d; }
        html += rowHtml(m, i, newCount && i < newCount);
      });
      feed.innerHTML = html;
    }
    $("more").hidden = !S.cursor;
    $("feedStatus").textContent = S.messages.length
      ? "Showing " + num(S.messages.length) + " of " + num(S.total)
      : "";
  }

  function refreshRowsFor(wallet) {
    Array.prototype.forEach.call($("feed").querySelectorAll(".cm-row"), function (el) {
      var i = Number(el.getAttribute("data-i"));
      var m = S.messages[i];
      if (m && (m.fromAddress === wallet || m.toAddress === wallet)) {
        el.outerHTML = rowHtml(m, i, false);
      }
    });
  }

  function select(i, opts) {
    opts = opts || {};
    if (i < 0 || i >= S.messages.length) return;
    var prev = $("feed").querySelector(".cm-row.is-selected");
    if (prev) { prev.classList.remove("is-selected"); prev.setAttribute("aria-selected", "false"); }
    S.selected = i;
    var el = $("feed").querySelector(".cm-row[data-i='" + i + "']");
    if (el) {
      el.classList.add("is-selected");
      el.setAttribute("aria-selected", "true");
      if (opts.scroll) el.scrollIntoView({ block: "nearest" });
      if (opts.focus) el.focus({ preventScroll: true });
    }
    openDetail(S.messages[i]);
  }

  // ---- inspector -------------------------------------------------------
  function personSection(w, fallbackName) {
    var p = person(w);
    var label = nameOf(w, fallbackName);
    var html = "<div class='cm-person'>" + avatarHtml(w, label) + "<div style='min-width:0'>" +
      "<div class='cm-person-name'><a href='" + esc(p.profilePath || adminProfileHref(w, p.username)) + "'>" + esc(label) + "</a> " +
      (p.muted ? "<span class='cm-badge cm-badge--muted' title='" + (p.mutedAt ? "Muted " + esc(fmtAgo(p.mutedAt)) : "") + "'>Muted</span>" : "") + "</div>" +
      "<div class='cm-wallet'>" + esc(adminWalletShort(w)) + " <button type='button' class='cm-copy' data-copy='" + esc(w) + "' title='Copy wallet'>copy</button></div>" +
      "</div></div>";
    return html;
  }

  function overviewHtml() {
    var html = "";
    var max = S.facets.senders.length ? S.facets.senders[0].count : 1;
    html += "<div class='cm-insp-sec cm-insp-overview'><h2 class='cm-insp-title'>Most active senders</h2>";
    if (!S.facets.senders.length) html += "<p class='cm-hint'>No one has chatted in this window.</p>";
    else {
      html += "<ul class='cm-rank'>";
      S.facets.senders.slice(0, 12).forEach(function (s) {
        var p = person(s.wallet);
        html += "<li data-user='" + esc(p.username || s.wallet) + "' title='Show only this player'>" +
          "<i class='cm-rank-bar' style='width:" + Math.max(4, Math.round(100 * s.count / max)) + "%'></i>" +
          "<span>" + esc(nameOf(s.wallet, s.displayName)) + (p.muted ? " <span class='cm-badge cm-badge--muted'>Muted</span>" : "") + "</span>" +
          "<span class='cm-rank-n'>" + num(s.count) + "</span></li>";
      });
      html += "</ul>";
    }
    html += "</div>";
    if (S.facets.rooms.length > 1 && !S.room) {
      var rmax = S.facets.rooms[0].count;
      html += "<div class='cm-insp-sec cm-insp-overview'><h2 class='cm-insp-title'>Busiest rooms</h2><ul class='cm-rank'>";
      S.facets.rooms.slice(0, 8).forEach(function (r) {
        html += "<li data-room='" + esc(r.roomId) + "' title='Show only this room'>" +
          "<i class='cm-rank-bar' style='width:" + Math.max(4, Math.round(100 * r.count / rmax)) + "%'></i>" +
          "<span>" + esc(roomName(r.roomId)) + "</span><span class='cm-rank-n'>" + num(r.count) + "</span></li>";
      });
      html += "</ul></div>";
    }
    html += "<div class='cm-insp-sec cm-insp-overview'><h2 class='cm-insp-title'>Shortcuts</h2><div class='cm-keys'>" +
      "<kbd>j</kbd><span>Next line</span><kbd>k</kbd><span>Previous line</span><kbd>m</kbd><span>Mute or unmute the sender</span>" +
      "<kbd>/</kbd><span>Search</span><kbd>r</kbd><span>Refresh</span><kbd>Esc</kbd><span>Close details</span></div>" +
      "<p class='cm-hint'>Select a line to see the conversation around it, who saw it, and moderation actions.</p></div>";
    return html;
  }

  function renderInspector() {
    var insp = $("inspector");
    var d = S.detail;
    if (!d) {
      insp.classList.remove("is-open");
      insp.innerHTML = overviewHtml();
      return;
    }
    insp.classList.add("is-open");
    if (d.loading) {
      insp.innerHTML = "<div class='cm-insp-sec'><h2 class='cm-insp-title'>Line<button type='button' class='cm-btn cm-btn--sm cm-insp-close' data-act='close'>Close</button></h2><div class='cm-skel' style='margin:0'></div></div>";
      return;
    }
    if (d.error) {
      insp.innerHTML = "<div class='cm-insp-sec'><h2 class='cm-insp-title'>Line<button type='button' class='cm-btn cm-btn--sm cm-insp-close' data-act='close'>Close</button></h2><p class='err'>" + esc(d.error) + "</p></div>";
      return;
    }
    var m = d.message;
    var w = m.fromAddress;
    var p = person(w);
    var html = "<div class='cm-insp-sec'><h2 class='cm-insp-title'>" + (m.kind === "whisper" ? "Whisper sender" : "Sender") +
      "<button type='button' class='cm-btn cm-btn--sm cm-insp-close' data-act='close'>Close</button></h2>" + personSection(w, m.displayName);
    html += "<div class='cm-actions'>" +
      "<button type='button' class='cm-btn cm-btn--sm " + (p.muted ? "cm-btn--primary" : "cm-btn--danger") + "' data-act='mute' data-w='" + esc(w) + "' title='Mute stops this player from sending room chat (m)'>" + (p.muted ? "Unmute" : "Mute") + "</button>" +
      (S.user ? "" : "<button type='button' class='cm-btn cm-btn--sm' data-act='only-user' data-w='" + esc(w) + "'>Only this player</button>") +
      (S.room ? "" : "<button type='button' class='cm-btn cm-btn--sm' data-act='only-room' data-room='" + esc(m.roomId) + "'>Only this room</button>") +
      (p.username ? "<button type='button' class='cm-btn cm-btn--sm' data-act='clear-name' data-w='" + esc(w) + "' title='Reset an offensive username'>Reset username</button>" : "") +
      "<a class='cm-btn cm-btn--sm' href='/admin/feedback?wallet=" + encodeURIComponent(w) + "'>Feedback</a>" +
      "</div></div>";

    html += "<div class='cm-insp-sec'><h2 class='cm-insp-title'>" + (m.kind === "whisper" ? "Whisper" : "Message") + "</h2>";
    if (m.kind === "whisper" && m.toAddress) {
      html += "<div class='cm-msg-meta' style='margin:0 0 0.45rem'><span>To " + adminPlayerLinkHtml({ wallet: m.toAddress, username: person(m.toAddress).username, displayName: nameOf(m.toAddress, m.toName) }) + "</span></div>";
    }
    html += "<div class='cm-msg'>" + hl(m.text) + "</div>";
    if (m.textOriginal) {
      html += "<div class='cm-orig'><div class='cm-orig-label'>Typed before filter</div><div class='cm-orig-text'>" + esc(m.textOriginal) + "</div></div>";
    }
    html += "<div class='cm-msg-meta'><span>" + esc(fmtFull(m.at)) + "</span><span>" + esc(fmtUtc(m.at)) + "</span><span>" + esc(roomName(m.roomId)) + "</span></div>";
    if (m.kind === "chat") {
      html += "<div class='cm-actions'><button type='button' class='cm-btn cm-btn--sm' data-act='sub' title='Replace this exact line for everyone'>Add substitution for this line</button></div>";
    }
    html += "</div>";

    var ctx = m.context || [];
    if (ctx.length > 1) {
      html += "<div class='cm-insp-sec'><h2 class='cm-insp-title'>" + (m.kind === "whisper" ? "Conversation" : "Around this line in " + esc(roomName(m.roomId))) + "</h2><div class='cm-ctx'>";
      var focusKey = keyOf(m);
      ctx.forEach(function (c, ci) {
        var focus = keyOf(c) === focusKey;
        html += "<div class='cm-ctx-line" + (focus ? " is-focus" : "") + "' data-ctx='" + ci + "'><time title='" + esc(fmtFull(c.at)) + "'>" + fmtClock(c.at) + "</time>" +
          "<div class='cm-ctx-text'><b>" + esc(nameOf(c.fromAddress, c.displayName)) + "</b> " + hl(c.text) +
          (c.hasOriginal ? " <span class='cm-badge cm-badge--filtered'>Filtered</span>" : "") + "</div></div>";
      });
      html += "</div></div>";
    }

    if (m.kind === "chat") {
      var live = m.audienceLive || [], back = m.audienceBacklog || [];
      html += "<div class='cm-insp-sec'><h2 class='cm-insp-title'>Who saw it</h2>";
      html += audienceHtml("In the room", live, "No one else was in the room.");
      html += audienceHtml("Joined within minutes", back, "No one joined in time to see it.");
      html += "</div>";
    }
    insp.innerHTML = html;
  }

  function audienceHtml(label, list, none) {
    if (!list.length) return "<p class='cm-hint' style='margin:0.15rem 0'>" + esc(label) + ": " + esc(none) + "</p>";
    var h = "<details class='cm-aud'" + (list.length <= 8 ? " open" : "") + "><summary>" + esc(label) + " <span>(" + num(list.length) + ")</span></summary><ul>";
    list.forEach(function (w) {
      var p = person(w);
      h += "<li>" + adminPlayerLinkHtml({ wallet: w, username: p.username, displayName: p.name }) + "</li>";
    });
    return h + "</ul></details>";
  }

  var detailReq = 0;
  function openDetail(m) {
    var id = ++detailReq;
    S.detail = { loading: true };
    renderInspector();
    var q = new URLSearchParams({ roomId: m.roomId, fromAddress: m.fromAddress, at: String(m.at), kind: m.kind });
    api("/api/admin/chat/message?" + q).then(function (out) {
      if (id !== detailReq) return;
      if (out.status !== 200 || !out.body.message) {
        S.detail = { error: out.status === 404 ? "This line is no longer in the log." : "Could not load details (" + out.status + ")." };
      } else {
        mergePeople(out.body.people);
        (out.body.message.context || []).forEach(rememberNames);
        S.detail = { message: out.body.message };
      }
      renderInspector();
    }).catch(function () {
      if (id !== detailReq) return;
      S.detail = { error: "Could not load details." };
      renderInspector();
    });
  }

  function closeDetail() {
    S.detail = null;
    detailReq++;
    var prev = $("feed").querySelector(".cm-row.is-selected");
    if (prev) prev.classList.remove("is-selected");
    S.selected = -1;
    renderInspector();
  }

  // ---- moderation ------------------------------------------------------
  function setMuted(w, muted, quiet) {
    var label = nameOf(w);
    return postModeration("channel_mute", w, { muted: muted }).then(function (out) {
      if (out.status !== 200) throw new Error(String(out.status));
      var p = person(w);
      S.people[w] = Object.assign({}, p, { muted: muted, mutedAt: muted ? Date.now() : null });
      refreshRowsFor(w);
      renderInspector();
      if (!quiet) toast((muted ? "Muted " : "Unmuted ") + label, { undo: function () { setMuted(w, !muted, true); } });
    }).catch(function () { toast("Could not update mute for " + label, { err: true }); });
  }

  function clearUsername(w) {
    var label = nameOf(w);
    if (!confirm("Reset the username of " + label + "? They will show as their wallet until they pick a new one.")) return;
    postModeration("clear_username", w).then(function (out) {
      if (out.status !== 200) throw new Error(String(out.status));
      toast("Username reset for " + label);
      search();
    }).catch(function () { toast("Could not reset the username.", { err: true }); });
  }

  // ---- substitutions ---------------------------------------------------
  var LINE_MAX = ${lineMax};
  function setSubStatus(msg, isErr) {
    var el = $("subStatus");
    el.textContent = msg || "";
    el.className = "cm-sub-status" + (isErr ? " err" : "");
  }
  function renderSubstitutions(list) {
    var rows = "";
    (list || []).forEach(function (s) {
      rows += "<tr data-id='" + esc(s.id) + "'>" +
        "<td><input type='text' data-field='trigger' maxlength='" + LINE_MAX + "' value='" + esc(s.trigger) + "'></td>" +
        "<td><input type='text' data-field='replacement' maxlength='" + LINE_MAX + "' value='" + esc(s.replacement) + "'></td>" +
        "<td><input type='checkbox' data-field='enabled'" + (s.enabled ? " checked" : "") + " aria-label='Enabled'></td>" +
        "<td><button type='button' class='cm-btn cm-btn--sm' data-action='save'>Save</button> " +
        "<button type='button' class='cm-btn cm-btn--sm cm-btn--danger' data-action='remove'>Remove</button></td></tr>";
    });
    if (!rows) rows = "<tr><td colspan='4' class='cm-hint'>No substitutions. Public chat is broadcast as typed.</td></tr>";
    $("subRows").innerHTML = rows;
    var on = (list || []).filter(function (s) { return s.enabled; }).length;
    $("subsCount").textContent = (list || []).length ? "· " + on + " active of " + list.length : "· none";
  }
  function loadSubstitutions() {
    return api("/api/admin/chat/substitutions").then(function (out) {
      if (out.status !== 200) { $("subs").hidden = true; return; }
      $("subs").hidden = false;
      renderSubstitutions(out.body.substitutions || []);
    }).catch(function () {});
  }
  function bindSubstitutions() {
    $("subAdd").addEventListener("click", function () {
      var trigger = $("subTrigger").value, replacement = $("subReplacement").value;
      api("/api/admin/chat/substitutions", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ trigger: trigger, replacement: replacement })
      }).then(function (out) {
        if (out.status !== 201) { setSubStatus((out.body && out.body.error) || "Add failed.", true); return; }
        $("subTrigger").value = ""; $("subReplacement").value = "";
        setSubStatus("Added.");
        return loadSubstitutions();
      }).catch(function () { setSubStatus("Add failed.", true); });
    });
    var tbody = $("subRows");
    tbody.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest("button[data-action]") : null;
      if (!btn) return;
      var tr = btn.closest("tr[data-id]");
      if (!tr) return;
      var id = tr.getAttribute("data-id");
      if (btn.getAttribute("data-action") === "remove") {
        if (!confirm("Remove this chat substitution?")) return;
        api("/api/admin/chat/substitutions/" + encodeURIComponent(id), { method: "DELETE" }).then(function (out) {
          if (out.status !== 200) { setSubStatus((out.body && out.body.error) || "Remove failed.", true); return; }
          setSubStatus("Removed.");
          return loadSubstitutions();
        }).catch(function () { setSubStatus("Remove failed.", true); });
        return;
      }
      api("/api/admin/chat/substitutions/" + encodeURIComponent(id), {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          trigger: tr.querySelector("input[data-field='trigger']").value,
          replacement: tr.querySelector("input[data-field='replacement']").value
        })
      }).then(function (out) {
        if (out.status !== 200) { setSubStatus((out.body && out.body.error) || "Save failed.", true); return; }
        setSubStatus("Saved.");
      }).catch(function () { setSubStatus("Save failed.", true); });
    });
    tbody.addEventListener("change", function (ev) {
      var box = ev.target;
      if (!box || box.getAttribute("data-field") !== "enabled") return;
      var tr = box.closest("tr[data-id]");
      api("/api/admin/chat/substitutions/" + encodeURIComponent(tr.getAttribute("data-id")), {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !!box.checked })
      }).then(function (out) {
        if (out.status !== 200) { box.checked = !box.checked; setSubStatus((out.body && out.body.error) || "Update failed.", true); return; }
        setSubStatus(box.checked ? "Enabled." : "Disabled.");
        return loadSubstitutions();
      }).catch(function () { box.checked = !box.checked; setSubStatus("Update failed.", true); });
    });
  }
  function prefillSubstitution(text) {
    var subs = $("subs");
    subs.open = true;
    $("subTrigger").value = String(text || "").slice(0, LINE_MAX);
    $("subReplacement").value = "";
    subs.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { $("subReplacement").focus(); }, 250);
  }

  // ---- events ----------------------------------------------------------
  var qTimer = null;
  function bind() {
    $("fKind").addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-v]"); if (!b) return;
      S.kind = b.getAttribute("data-v"); S.messages = []; search();
    });
    $("fDays").addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-v]"); if (!b) return;
      S.days = Number(b.getAttribute("data-v")); search();
    });
    $("fQ").addEventListener("input", function () {
      clearTimeout(qTimer);
      qTimer = setTimeout(function () { var v = $("fQ").value.trim(); if (v !== S.q) { S.q = v; search(); } }, 280);
    });
    $("fRoom").addEventListener("change", function () { S.room = $("fRoom").value; search(); });
    function applyUser() { var v = $("fUser").value.trim(); if (v !== S.user) { S.user = v; search(); } }
    $("fUser").addEventListener("change", applyUser);
    $("fUser").addEventListener("keydown", function (ev) { if (ev.key === "Enter") applyUser(); });
    $("fFiltered").addEventListener("change", function () { S.filtered = $("fFiltered").checked; search(); });
    $("fClear").addEventListener("click", function () {
      S.kind = "chat"; S.days = 7; S.room = ""; S.user = ""; S.q = ""; S.filtered = false;
      $("fQ").value = ""; $("fUser").value = "";
      search();
    });
    $("refresh").addEventListener("click", search);
    $("live").addEventListener("change", function () { setLive($("live").checked); });
    $("more").addEventListener("click", loadMore);

    $("feed").addEventListener("click", function (ev) {
      if (ev.target.closest("a")) return;
      var row = ev.target.closest(".cm-row"); if (!row) return;
      select(Number(row.getAttribute("data-i")), { focus: true });
    });

    $("inspector").addEventListener("click", function (ev) {
      var copy = ev.target.closest("[data-copy]");
      if (copy) {
        var v = copy.getAttribute("data-copy");
        (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(
          function () { toast("Wallet copied"); }, function () { window.prompt("Wallet", v); });
        return;
      }
      var rank = ev.target.closest("[data-user],[data-room]");
      if (rank && rank.tagName === "LI") {
        if (rank.hasAttribute("data-user")) S.user = rank.getAttribute("data-user");
        else S.room = rank.getAttribute("data-room");
        search();
        return;
      }
      var ctx = ev.target.closest("[data-ctx]");
      if (ctx && S.detail && S.detail.message) {
        var c = S.detail.message.context[Number(ctx.getAttribute("data-ctx"))];
        if (!c || keyOf(c) === keyOf(S.detail.message)) return;
        var idx = S.messages.findIndex(function (m) { return keyOf(m) === keyOf(c); });
        if (idx >= 0) select(idx, { scroll: true });
        else openDetail(c);
        return;
      }
      var act = ev.target.closest("[data-act]"); if (!act) return;
      var a = act.getAttribute("data-act");
      if (a === "close") closeDetail();
      else if (a === "mute") setMuted(act.getAttribute("data-w"), !person(act.getAttribute("data-w")).muted);
      else if (a === "only-user") { var w = act.getAttribute("data-w"); S.user = person(w).username || w; search(); }
      else if (a === "only-room") { S.room = act.getAttribute("data-room"); search(); }
      else if (a === "clear-name") clearUsername(act.getAttribute("data-w"));
      else if (a === "sub" && S.detail && S.detail.message) prefillSubstitution(S.detail.message.text);
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var t = ev.target;
      var typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (ev.key === "Escape") {
        if (typing && t.blur) { t.blur(); return; }
        if (S.detail) closeDetail();
        return;
      }
      if (typing) return;
      if (ev.key === "/") { ev.preventDefault(); $("fQ").focus(); $("fQ").select(); }
      else if (ev.key === "j" || ev.key === "ArrowDown") {
        ev.preventDefault();
        if (S.selected < S.messages.length - 1) select(S.selected + 1, { scroll: true, focus: true });
        else if (S.cursor) loadMore();
      }
      else if (ev.key === "k" || ev.key === "ArrowUp") { ev.preventDefault(); if (S.selected > 0) select(S.selected - 1, { scroll: true, focus: true }); }
      else if (ev.key === "m" && S.selected >= 0) { var w = S.messages[S.selected].fromAddress; setMuted(w, !person(w).muted); }
      else if (ev.key === "r") search();
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden && S.liveTimer) pollLive(); });
  }

  function showGate(msg) {
    $("cm").hidden = true;
    clearInterval(S.liveTimer);
    $("gate").innerHTML = "<div class='ms-auth-gate ms-auth-gate--standalone'><div class='ms-auth-gate-msg'>" + esc(msg) + "</div></div>";
  }

  function start() {
    token = readAuthToken();
    if (!token) { showGate("You must be signed in."); return; }
    $("cm").hidden = false;
    readUrl();
    syncControls();
    bind();
    bindSubstitutions();
    renderInspector();
    loadSubstitutions();
    search();
    var live = false;
    try { live = localStorage.getItem("nspace_admin_chat_live") === "1"; } catch (e) {}
    if (live) setLive(true);
  }

  start();
})();
  </script>
</body>
</html>`;
}
