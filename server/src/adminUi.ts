/**
 * Shared look and page helpers for the `/admin/*` pages: cards with one-line rows, switches,
 * segmented controls, tables, pagers. Use with `<body class="ms-site ms-site--wide">` so the
 * header keeps the same width from page to page.
 */
export function adminUiCss(): string {
  return `
    html { scrollbar-gutter: stable; color-scheme: dark; }
    .adm-card { margin: 0 0 1rem; border: 1px solid #243044; border-radius: 12px; background: #131b27; min-width: 0; }
    .adm-card > h2, .adm-head h2 { margin: 0; padding: 0.7rem 0.9rem 0.4rem; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #8b9cb3; }
    .adm-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.55rem 0.9rem; }
    .adm-head h2 { padding: 0; }
    .adm-body { padding: 0.35rem 0.9rem 0.9rem; }
    .adm-cols { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0 1rem; align-items: start; }
    @media (min-width: 860px) { .adm-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); } .adm-cols--side { grid-template-columns: minmax(0, 1fr) 20rem; } }
    .adm-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; flex-wrap: wrap; min-height: 2.2rem; padding: 0.55rem 0.9rem; border-top: 1px solid #1e293a; }
    .adm-card > h2 + .adm-row { border-top: 0; }
    .adm-label { flex: 1 1 12rem; min-width: 0; font-size: 0.9rem; font-weight: 600; color: #e6edf7; }
    .adm-label small { display: block; margin-top: 0.1rem; font-size: 0.76rem; font-weight: 400; color: #8b9cb3; }
    .adm-label a, .adm-hint a { color: #7ab8ff; }
    .adm-tag { margin-left: 0.4rem; padding: 0.05rem 0.4rem; border: 1px solid #5a4a2a; border-radius: 999px; font-size: 0.66rem; font-weight: 600; color: #ffd28a; white-space: nowrap; }
    .adm-switch { appearance: none; -webkit-appearance: none; flex: none; position: relative; width: 2.6rem; height: 1.5rem; margin: 0; border-radius: 999px; background: #334155; cursor: pointer; transition: background 0.15s; }
    .adm-switch::after { content: ""; position: absolute; top: 0.2rem; left: 0.2rem; width: 1.1rem; height: 1.1rem; border-radius: 50%; background: #fff; transition: transform 0.15s; }
    .adm-switch:checked { background: #22a06b; }
    .adm-switch:checked::after { transform: translateX(1.1rem); }
    .adm-switch:disabled { opacity: 0.45; cursor: not-allowed; }
    .adm-seg { display: inline-flex; flex-wrap: wrap; padding: 0.15rem; border-radius: 9px; background: #0b1119; border: 1px solid #263348; }
    .adm-seg label { position: relative; cursor: pointer; }
    .adm-seg input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .adm-seg span, .adm-seg button { display: block; padding: 0.3rem 0.7rem; border: 0; border-radius: 7px; background: transparent; font: inherit; font-size: 0.8rem; font-weight: 600; color: #9fb0c7; cursor: pointer; }
    .adm-seg input:checked + span, .adm-seg button[aria-pressed="true"] { background: var(--ms-accent, #2b5ea7); color: #fff; }
    .adm-seg b { margin-left: 0.3rem; font-weight: 600; opacity: 0.7; }
    .adm-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0 0 0.75rem; }
    .adm-input { box-sizing: border-box; min-width: 0; height: 2.2rem; padding: 0 0.7rem; border: 1px solid #263348; border-radius: 8px; background: #0b1119; color: #d8e2f0; font: inherit; font-size: 0.84rem; }
    .adm-input--grow { flex: 1 1 14rem; }
    .adm-input[type="number"] { width: 5.5rem; text-align: right; }
    .adm-text { flex: 1 1 100%; width: 100%; box-sizing: border-box; min-height: 3.2rem; resize: vertical; background: #0b1119; color: #d8e2f0; border: 1px solid #263348; border-radius: 8px; padding: 0.45rem 0.6rem; font: inherit; font-size: 0.84rem; }
    .adm-btn { min-height: 2.2rem; background: var(--ms-accent, #2b5ea7); color: #eef6ff; border: 1px solid var(--ms-accent-hover-border, #4d83d0); border-radius: 8px; padding: 0.3rem 0.9rem; cursor: pointer; font: inherit; font-size: 0.82rem; font-weight: 600; white-space: nowrap; }
    .adm-btn--quiet { background: #1a2434; border-color: #2f3e55; color: #d5e0ee; }
    .adm-btn:hover:not(:disabled) { filter: brightness(1.12); }
    .adm-btn:disabled { opacity: 0.45; cursor: default; }
    .adm-switch:focus-visible, .adm-seg input:focus-visible + span, .adm-seg button:focus-visible, .adm-btn:focus-visible, .adm-input:focus-visible, .adm-text:focus-visible { outline: 2px solid var(--ms-link, #79b8ff); outline-offset: 2px; }
    .adm-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(7.5rem, 1fr)); gap: 0.6rem; margin: 0 0 1rem; }
    .adm-stat { padding: 0.55rem 0.75rem; border: 1px solid #243044; border-radius: 10px; background: #131b27; min-width: 0; }
    .adm-stat b { display: block; font-size: 1.1rem; color: #e6edf7; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .adm-stat span { font-size: 0.74rem; font-weight: 400; color: #8b9cb3; }
    .ms-site .adm-table { width: 100%; margin: 0; border-collapse: collapse; font-size: 0.84rem; }
    .ms-site .adm-table th, .ms-site .adm-table td { padding: 0.5rem 0.9rem; border-bottom: 0; border-top: 1px solid #1e293a; text-align: left; vertical-align: middle; }
    .ms-site .adm-table th { padding-block: 0.4rem; font-size: 0.7rem; font-weight: 600; letter-spacing: 0.04em; color: #8b9cb3; }
    .adm-table tr[data-href] { cursor: pointer; }
    .adm-table tr[data-href]:hover { background: #182334; }
    .adm-table .adm-dim { font-weight: 400; color: #9fb0c7; }
    .adm-table .adm-nowrap { white-space: nowrap; }
    .ms-site .adm-table img.ident { display: inline-block; width: 22px; height: 22px; margin-right: 0.45rem; vertical-align: middle; }
    .adm-scroll { overflow-x: auto; }
    @media (max-width: 640px) {
      .adm-hide-sm { display: none; }
      .ms-site .adm-table th, .ms-site .adm-table td { padding-inline: 0.45rem; }
      .ms-site .adm-table th:first-child, .ms-site .adm-table td:first-child { padding-left: 0.9rem; }
      .ms-site .adm-table th:last-child, .ms-site .adm-table td:last-child { padding-right: 0.9rem; }
    }
    @media (pointer: coarse) {
      .adm-input { height: 2.6rem; font-size: 16px; }
      .adm-text { font-size: 16px; }
      .adm-btn { min-height: 2.6rem; }
      .adm-seg span, .adm-seg button { padding: 0.65rem 0.8rem; }
      .adm-switch { width: 3.3rem; height: 1.9rem; }
      .adm-switch::after { width: 1.5rem; height: 1.5rem; }
      .adm-switch:checked::after { transform: translateX(1.4rem); }
    }
    .adm-pager { display: flex; align-items: center; justify-content: center; gap: 0.7rem; padding: 0.55rem; border-top: 1px solid #1e293a; font-size: 0.8rem; color: #9fb0c7; }
    .adm-badge { display: inline-block; padding: 0.1rem 0.5rem; border-radius: 999px; font-size: 0.7rem; font-weight: 700; text-transform: capitalize; background: #1e293b; color: #a9b8cc; }
    .adm-badge--blue { background: #1e3a5f; color: #93c5fd; }
    .adm-badge--amber { background: #3b2f14; color: #fcd34d; }
    .adm-badge--green { background: #14352a; color: #86efac; }
    .adm-hint { margin: 0; font-size: 0.8rem; font-weight: 400; color: #8b9cb3; }
    .adm-empty { margin: 0; padding: 1.6rem 0.9rem; text-align: center; font-size: 0.84rem; font-weight: 400; color: #8b9cb3; }
    .adm-toast { position: fixed; left: 50%; bottom: 1.25rem; transform: translateX(-50%); z-index: 50; max-width: 90vw; padding: 0.5rem 1rem; border-radius: 999px; font-size: 0.84rem; font-weight: 600; background: #14532d; color: #dcfce7; box-shadow: 0 8px 24px rgba(0,0,0,0.4); }
    .adm-toast--err { background: #7f1d1d; color: #fee2e2; }
    .adm-chart { display: flex; gap: 0.5rem; }
    .adm-chart__axis { display: flex; flex-direction: column; justify-content: space-between; align-items: flex-end; height: 110px; font-size: 0.68rem; font-weight: 400; line-height: 1; color: #8b9cb3; font-variant-numeric: tabular-nums; }
    .adm-chart__main { flex: 1; min-width: 0; }
    .adm-chart__cols { display: grid; gap: 2px; align-items: end; height: 110px; border-bottom: 1px solid #263348; }
    .adm-chart__cols i { display: block; border-radius: 2px 2px 0 0; background: #5aa0ff; }
    .adm-chart--violet i { background: #a78bfa; }
    .adm-chart__days { display: grid; gap: 2px; margin-top: 0.3rem; font-size: 0.68rem; font-weight: 400; text-align: center; color: #8b9cb3; }
    [hidden] { display: none !important; }
  `;
}

/** Page helpers. No IIFE: paste near the top of the page's own `<script>`. */
export function adminUiClientJs(): string {
  return `
    function readAuthToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
      return sessionStorage.getItem("nspace_analytics_auth_token") ||
        sessionStorage.getItem("nspace_pending_payouts_token") || "";
    }
    function esc(s) {
      return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    /** What to show instead of the page: 0 for no token, else the HTTP status. */
    function admGate(status) {
      var msg = !status ? "You must be signed in."
        : status === 401 ? "Your session has expired. Sign in again from the wallet menu."
        : status === 403 ? "Access denied for this wallet."
        : "Could not load this page (" + esc(status) + ").";
      return "<div class='ms-panel'><div class='ms-auth-gate ms-auth-gate--standalone'><div class='ms-auth-gate-msg'>" + msg + "</div></div></div>";
    }
    var admToastTimer = null;
    function admToast(text, bad) {
      var el = document.getElementById("admToast");
      if (!el) {
        el = document.createElement("div");
        el.id = "admToast";
        el.setAttribute("role", "status");
        document.body.appendChild(el);
      }
      el.textContent = text;
      el.className = "adm-toast" + (bad ? " adm-toast--err" : "");
      el.hidden = false;
      clearTimeout(admToastTimer);
      admToastTimer = setTimeout(function () { el.hidden = true; }, bad ? 6000 : 2200);
    }
    /** JSON request with the session token. Never throws; status 0 means the network failed. */
    async function admApi(path, method, body) {
      try {
        var r = await fetch(path, {
          method: method || "GET",
          headers: Object.assign({ authorization: "Bearer " + readAuthToken() }, body ? { "content-type": "application/json" } : {}),
          body: body ? JSON.stringify(body) : undefined,
          cache: "no-store",
        });
        return { ok: r.ok, status: r.status, body: await r.json().catch(function () { return {}; }) };
      } catch (e) {
        return { ok: false, status: 0, body: {} };
      }
    }
    function admError(out) {
      if (out.status === 401) return "Session expired. Sign in again.";
      if (!out.status) return "Network error";
      if (out.status === 500) return "Server error";
      return out.body && out.body.error ? String(out.body.error).replace(/_/g, " ") : "Failed (" + out.status + ")";
    }
    /** Short UTC date (time of day for today), full time on hover. */
    function admDate(t) {
      var d = new Date(t);
      if (!t || isNaN(d.getTime())) return "-";
      var iso = d.toISOString(), now = new Date().toISOString();
      var short = iso.slice(0, 10) === now.slice(0, 10) ? iso.slice(11, 16)
        : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC", year: iso.slice(0, 4) === now.slice(0, 4) ? undefined : "numeric" });
      return "<span title='" + iso.slice(0, 19).replace("T", " ") + " UTC'>" + short + "</span>";
    }
    /** Pager markup, empty for one page. The page listens for clicks on [data-page]. */
    function admPager(page, pages) {
      if (pages <= 1) return "";
      function btn(to, label, text) {
        return "<button type='button' class='adm-btn adm-btn--quiet' data-page='" + to + "' aria-label='" + label + "'" + (to < 0 || to >= pages ? " disabled" : "") + ">" + text + "</button>";
      }
      return "<div class='adm-pager'>" + btn(page - 1, "Previous page", "‹") + "<span>" + (page + 1) + " / " + pages + "</span>" + btn(page + 1, "Next page", "›") + "</div>";
    }
    /** Bar chart from 0 to the highest value; foot is optional markup under the bars. */
    function admBars(values, titles, cls, foot) {
      var top = Math.max.apply(null, values.concat([1]));
      return "<div class='adm-chart " + (cls || "") + "'><div class='adm-chart__axis'><span>" + Math.round(top) + "</span><span>0</span></div><div class='adm-chart__main'>" +
        "<div class='adm-chart__cols' style='grid-template-columns:repeat(" + values.length + ",minmax(0,1fr))'>" +
        values.map(function (v, i) { return "<i style='height:" + (v > 0 ? Math.max(2, Math.round(v / top * 100)) : 0) + "%' title='" + esc(titles[i]) + "'></i>"; }).join("") + "</div>" + (foot || "") + "</div></div>";
    }
    var admIdenticons = {};
    function admIdenticon(wallet) {
      if (!admIdenticons[wallet]) {
        admIdenticons[wallet] = fetch("/api/identicon/" + encodeURIComponent(wallet))
          .then(function (r) { return r.ok ? r.json() : {}; })
          .then(function (j) { return String(j.identicon || ""); })
          .catch(function () { return ""; });
      }
      return admIdenticons[wallet];
    }
    function admIdentImg(wallet) {
      return wallet ? "<img class='ident' data-ident='" + esc(wallet) + "' alt=''/>" : "";
    }
    /** Fills every admIdentImg() under root, all at once. */
    function admLoadIdenticons(root) {
      root.querySelectorAll("img[data-ident]").forEach(function (img) {
        admIdenticon(img.getAttribute("data-ident")).then(function (url) { if (url) img.src = url; });
      });
    }
  `;
}
