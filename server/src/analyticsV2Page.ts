import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/**
 * Analytics 2.0 (`/analytics/v2`): one compact range snapshot from the Analytics Service
 * (`/api/analytics/v2/stats`), rendered with plain SVG. Includes a community card that only
 * carries aggregates, for sharing as text or an image.
 *
 * The inline script avoids template literals and regex so this file's template stays plain.
 */
export function analyticsV2PageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Analytics 2.0</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    :root {
      color-scheme: dark;
      --bg: var(--ms-bg, #0f1419);
      --surface: #161d2a;
      --surface-2: #1d2636;
      --line: #283244;
      --grid: #232d3e;
      --text: #e6edf3;
      --text-2: #9fb0c7;
      --text-3: #6b7d95;
      --series-1: #338ced;
      --series-2: #e76624;
      --brand: #fc8702;
      --up: #3fb950;
      --down: #f85149;
    }
    html, body { background: var(--bg); color: var(--text); }
    body.ms-site { margin-top: 0; margin-bottom: 0; padding-left: 16px; padding-right: 16px; }
    .wrap { max-width: 1240px; margin: 0 auto; }
    .page-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 0.75rem 1.5rem; margin: 0 0 1rem; }
    .page-head h1 { margin: 0; font-size: 1.45rem; letter-spacing: -0.02em; }
    .page-head h1 small { color: var(--text-3); font-weight: 500; font-size: 0.85rem; margin-left: 0.4rem; }
    .status { color: var(--text-2); font-size: 0.82rem; margin: 0.25rem 0 0; min-height: 1.1em; }
    .status .err { color: var(--down); }
    .ranges { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
    .chip { background: transparent; color: var(--text-2); border: 1px solid var(--line); border-radius: 999px; padding: 0.3rem 0.75rem; font: inherit; font-size: 0.8rem; cursor: pointer; }
    .chip:hover { color: var(--text); border-color: #3a4a63; }
    .chip[aria-pressed="true"] { background: var(--surface-2); color: var(--text); border-color: var(--series-1); }
    .custom { display: inline-flex; gap: 0.3rem; align-items: center; font-size: 0.8rem; color: var(--text-3); }
    .custom input { background: var(--surface); color: var(--text); border: 1px solid var(--line); border-radius: 6px; padding: 0.22rem 0.35rem; font: inherit; font-size: 0.78rem; color-scheme: dark; }
    .utc { font-size: 0.66rem; letter-spacing: 0.08em; color: var(--text-3); border: 1px solid var(--line); border-radius: 4px; padding: 0.1rem 0.35rem; }
    .panel { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 1rem; min-width: 0; }
    .panel h2 { margin: 0 0 0.2rem; font-size: 0.98rem; }
    .panel .sub { margin: 0 0 0.8rem; color: var(--text-3); font-size: 0.78rem; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr)); gap: 1rem; margin-bottom: 1rem; }
    .section { margin-bottom: 1rem; }
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.6rem; margin-bottom: 1rem; }
    .tile { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 0.7rem 0.8rem; min-width: 0; }
    .tile .lab { color: var(--text-2); font-size: 0.76rem; }
    .tile .val { font-size: 1.45rem; font-weight: 700; letter-spacing: -0.02em; margin-top: 0.15rem; font-variant-numeric: tabular-nums; }
    .tile .meta { font-size: 0.72rem; color: var(--text-3); margin-top: 0.15rem; display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .delta { font-variant-numeric: tabular-nums; }
    .delta.up { color: var(--up); }
    .delta.down { color: var(--down); }
    .delta.flat { color: var(--text-3); }
    .chart { position: relative; }
    .chart svg { display: block; width: 100%; height: auto; overflow: visible; }
    .chart .axis text, .chart text.axis { fill: var(--text-3); font-size: 10px; font-variant-numeric: tabular-nums; }
    .legend { display: flex; gap: 0.9rem; font-size: 0.75rem; color: var(--text-2); margin: 0 0 0.5rem; flex-wrap: wrap; }
    .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 0.35rem; vertical-align: -1px; }
    .tip { position: absolute; pointer-events: none; background: #0b1017; border: 1px solid #34435a; border-radius: 8px; padding: 0.45rem 0.6rem; font-size: 0.76rem; color: var(--text); white-space: nowrap; z-index: 5; display: none; box-shadow: 0 8px 20px rgba(0,0,0,0.35); }
    .tip b { display: block; margin-bottom: 0.2rem; }
    .tip .k { color: var(--text-2); }
    .tip i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; margin-right: 0.3rem; }
    .heat { display: grid; grid-template-columns: 2.4rem repeat(24, 1fr); gap: 2px; font-size: 10px; color: var(--text-3); }
    .heat .c { aspect-ratio: 1 / 1; border-radius: 3px; background: var(--surface-2); min-width: 0; }
    .heat .rl { display: flex; align-items: center; }
    .heat .hl { text-align: center; }
    .scale { display: flex; align-items: center; gap: 0.4rem; margin-top: 0.6rem; font-size: 0.72rem; color: var(--text-3); }
    .scale .bar { height: 8px; width: 140px; border-radius: 4px; }
    .hbars { display: grid; grid-template-columns: minmax(5rem, 9rem) 1fr auto auto; gap: 0.35rem 0.6rem; align-items: center; font-size: 0.82rem; }
    .hbars .track { height: 12px; }
    .hbars .fill { height: 100%; background: var(--series-1); border-radius: 0 4px 4px 0; min-width: 2px; }
    .hbars .num { text-align: right; font-variant-numeric: tabular-nums; color: var(--text); }
    .hbars .num2 { text-align: right; font-variant-numeric: tabular-nums; color: var(--text-3); font-size: 0.76rem; }
    .hbars .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-2); }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th, td { padding: 0.45rem 0.4rem; border-bottom: 1px solid var(--grid); text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    th:first-child, td:first-child, th.l, td.l { text-align: left; }
    th { color: var(--text-3); font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; cursor: pointer; user-select: none; }
    th[aria-sort] { color: var(--text); }
    td .who { display: inline-flex; align-items: center; gap: 0.45rem; max-width: 15rem; }
    td .who img, td .who .ph { width: 20px; height: 20px; border-radius: 50%; flex-shrink: 0; background: var(--surface-2); }
    td .who span { overflow: hidden; text-overflow: ellipsis; }
    td a { color: inherit; text-decoration: none; }
    td a:hover { text-decoration: underline; }
    .badge { font-size: 0.64rem; border: 1px solid var(--line); border-radius: 4px; padding: 0 0.25rem; color: var(--text-2); margin-left: 0.25rem; }
    .more { margin-top: 0.6rem; }
    details.tablev { margin-top: 0.6rem; font-size: 0.78rem; color: var(--text-2); }
    details.tablev summary { cursor: pointer; }
    .card-wrap { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1rem; align-items: start; }
    @media (max-width: 860px) { .card-wrap { grid-template-columns: 1fr; } }
    .ccard { border-radius: 16px; padding: 1.2rem 1.3rem; background: radial-gradient(120% 140% at 100% 0%, rgba(252,135,2,0.22), rgba(252,135,2,0) 45%), linear-gradient(160deg, #1a2333, #121a26); border: 1px solid #2c3a51; }
    .ccard .ch { display: flex; justify-content: space-between; gap: 1rem; align-items: baseline; flex-wrap: wrap; }
    .ccard .brandline { font-weight: 800; letter-spacing: -0.03em; text-transform: uppercase; font-size: 1.05rem; }
    .ccard .brandline span { color: var(--brand); }
    .ccard .period { color: var(--text-2); font-size: 0.85rem; }
    .ccard .big { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 0.9rem 1rem; margin-top: 1rem; }
    .ccard .big div b { display: block; font-size: 1.6rem; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .ccard .big div span { color: var(--text-2); font-size: 0.78rem; }
    .ccard .foot { margin-top: 1rem; color: var(--text-2); font-size: 0.8rem; display: flex; gap: 1.2rem; flex-wrap: wrap; }
    .actions { display: flex; flex-direction: column; gap: 0.45rem; min-width: 11rem; }
    .btn { background: var(--surface-2); color: var(--text); border: 1px solid #34435a; border-radius: 8px; padding: 0.5rem 0.8rem; font: inherit; font-size: 0.82rem; cursor: pointer; text-align: left; }
    .btn:hover { border-color: var(--series-1); }
    .note { color: var(--text-3); font-size: 0.74rem; line-height: 1.5; margin: 0.4rem 0 1.5rem; }
    .gate { padding: 2rem 1rem; text-align: center; color: var(--text-2); }
    .hidden { display: none !important; }
    .skeleton { opacity: 0.45; transition: opacity 200ms ease; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("analyticsV2")}
  <main class="wrap">
    <div class="page-head">
      <div>
        <h1>Analytics <small>2.0</small></h1>
        <p id="status" class="status">Loading…</p>
      </div>
      <div class="ranges" role="group" aria-label="Time range">
        <span class="utc">UTC</span>
        <button type="button" class="chip" data-range="today">Today</button>
        <button type="button" class="chip" data-range="yesterday">Yesterday</button>
        <button type="button" class="chip" data-range="7d">7 days</button>
        <button type="button" class="chip" data-range="30d">30 days</button>
        <button type="button" class="chip" data-range="thisMonth">This month</button>
        <button type="button" class="chip" data-range="lastMonth">Last month</button>
        <button type="button" class="chip" data-range="all">All time</button>
        <span class="custom"><input type="date" id="fromIn" aria-label="From (UTC)"/>–<input type="date" id="toIn" aria-label="To (UTC)"/></span>
      </div>
    </div>

    <div id="gate" class="panel gate hidden"></div>

    <div id="content" class="hidden">
      <section class="panel section" aria-labelledby="cardTitle">
        <h2 id="cardTitle">Community card</h2>
        <p class="sub">Totals only, no wallets or names. Copy the text for Telegram or X, or save the image.</p>
        <div class="card-wrap">
          <div id="ccard" class="ccard"></div>
          <div class="actions">
            <button type="button" class="btn" id="copyText">Copy as text</button>
            <button type="button" class="btn" id="saveImg">Download image</button>
            <span id="copyState" class="status"></span>
          </div>
        </div>
      </section>

      <div id="tiles" class="tiles"></div>

      <div class="grid-2">
        <section class="panel">
          <h2 id="playersTitle">Players per day</h2>
          <p class="sub" id="playersSub">Signed-in wallets each UTC day, split by first-ever visit.</p>
          <div class="legend" id="playersLegend"><span><i style="background:var(--series-1)"></i>Returning</span><span><i style="background:var(--series-2)"></i>New</span></div>
          <div class="chart" id="playersChart"></div>
        </section>
        <section class="panel">
          <h2>When people play</h2>
          <p class="sub">Average players active in each UTC hour, by weekday.</p>
          <div id="heat"></div>
        </section>
      </div>

      <div class="grid-2">
        <section class="panel">
          <h2>Hours played per day</h2>
          <p class="sub">Active time (idle gaps capped at 5 min), everyone incl. guests.</p>
          <div class="chart" id="hoursChart"></div>
        </section>
        <section class="panel">
          <h2>NIM paid out per day</h2>
          <p class="sub">Payout transactions sent to players.</p>
          <div class="chart" id="nimChart"></div>
        </section>
      </div>

      <div class="grid-2">
        <section class="panel">
          <h2>Top rooms</h2>
          <p class="sub">By hours played. Right column: distinct players.</p>
          <div id="rooms" class="hbars"></div>
        </section>
        <section class="panel">
          <h2>Engagement</h2>
          <p class="sub">How new players stick, and how play is spread.</p>
          <div id="engage" class="hbars"></div>
        </section>
      </div>

      <section class="panel section">
        <h2>How long new players stay</h2>
        <p class="sub" id="lifeSub">New players in this range, by how long they kept playing.</p>
        <div id="lifespan" class="hbars"></div>
        <p class="sub" id="lifeNote" style="margin:0.8rem 0 0"></p>
      </section>

      <section class="panel section">
        <h2>Players</h2>
        <p class="sub">Top 100 by active time in the range. Click a column to sort.</p>
        <div class="table-wrap"><table id="ptable"></table></div>
        <button type="button" class="btn more hidden" id="pmore">Show all 100</button>
      </section>

      <details class="tablev panel section">
        <summary>Daily table</summary>
        <div class="table-wrap" style="margin-top:0.6rem"><table id="dtable"></table></div>
      </details>

      <p class="note" id="notes"></p>
    </div>
  </main>
  <div class="tip" id="tip"></div>

  <script>
  (function () {
    "use strict";
    var DAY = 86400000;
    var statusEl = document.getElementById("status");
    var gateEl = document.getElementById("gate");
    var contentEl = document.getElementById("content");
    var tipEl = document.getElementById("tip");
    var state = { data: null, sortKey: "activeMs", sortDir: -1, showAll: false };

    function esc(s) {
      return String(s == null ? "" : s)
        .split("&").join("&amp;").split("<").join("&lt;").split(">").join("&gt;")
        .split('"').join("&quot;").split("'").join("&#39;");
    }
    function utcDay(ts) { return new Date(ts).toISOString().slice(0, 10); }
    function dayMs(d) { return Date.parse(d + "T00:00:00Z"); }
    function fmtInt(n) { return Math.round(Number(n) || 0).toLocaleString("en-US"); }
    function fmtCompact(n) {
      n = Number(n) || 0;
      var a = Math.abs(n);
      if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
      if (a >= 1e4) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1) + "K";
      return fmtInt(n);
    }
    function hours(ms) { return (Number(ms) || 0) / 3600000; }
    function fmtHours(ms) {
      var h = hours(ms);
      return h >= 100 ? fmtCompact(h) : h >= 10 ? h.toFixed(0) : h.toFixed(1);
    }
    function fmtDur(ms) {
      if (ms == null) return "–";
      var m = Math.round(ms / 60000);
      if (m < 60) return m + " min";
      var h = Math.floor(m / 60);
      return h + " h " + (m % 60) + " min";
    }
    function fmtNim(s) { return fmtCompact(Math.round(Number(s) || 0)); }
    function pct(a, b) { return b ? Math.round((a / b) * 100) : null; }
    function fmtDayLabel(d) {
      var dt = new Date(dayMs(d));
      return dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    }
    function periodLabel(from, to) {
      if (from === to) {
        return new Date(dayMs(from)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
      }
      var a = new Date(dayMs(from)), b = new Date(dayMs(to));
      var sameYear = a.getUTCFullYear() === b.getUTCFullYear();
      var o = { month: "short", day: "numeric", timeZone: "UTC" };
      if (!sameYear) o.year = "numeric";
      return a.toLocaleDateString("en-US", o) + " – " + b.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    }

    /* ---------- range state (URL) ---------- */
    function rangeFor(key) {
      var now = Date.now();
      var today = utcDay(now);
      var t = new Date(dayMs(today));
      if (key === "today") return { from: today, to: today };
      if (key === "yesterday") { var y = utcDay(now - DAY); return { from: y, to: y }; }
      if (key === "30d") return { from: utcDay(dayMs(today) - 29 * DAY), to: today };
      if (key === "thisMonth") return { from: today.slice(0, 8) + "01", to: today };
      if (key === "lastMonth") {
        var firstThis = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1);
        var lastPrev = firstThis - DAY;
        var lp = utcDay(lastPrev);
        return { from: lp.slice(0, 8) + "01", to: lp };
      }
      if (key === "all") return { from: utcDay(dayMs(today) - 399 * DAY), to: today, all: true };
      return { from: utcDay(dayMs(today) - 6 * DAY), to: today };
    }
    function readRange() {
      var q = new URLSearchParams(location.search);
      var from = q.get("from"), to = q.get("to");
      if (from && to && from.length === 10 && to.length === 10 && from <= to) return { key: "custom", from: from, to: to };
      var key = q.get("range") || "7d";
      var r = rangeFor(key);
      return { key: key, from: r.from, to: r.to, all: r.all };
    }
    function setRange(key, from, to) {
      var q = new URLSearchParams();
      if (key === "custom") { q.set("from", from); q.set("to", to); } else if (key !== "7d") { q.set("range", key); }
      var qs = q.toString();
      history.pushState({}, "", location.pathname + (qs ? "?" + qs : ""));
      load();
    }
    document.querySelectorAll("[data-range]").forEach(function (b) {
      b.addEventListener("click", function () { setRange(b.getAttribute("data-range")); });
    });
    function onCustom() {
      var f = document.getElementById("fromIn").value, t = document.getElementById("toIn").value;
      if (f && t && f <= t) setRange("custom", f, t);
    }
    document.getElementById("fromIn").addEventListener("change", onCustom);
    document.getElementById("toIn").addEventListener("change", onCustom);
    window.addEventListener("popstate", load);

    /* ---------- auth ---------- */
    function readToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
      return sessionStorage.getItem("nspace_analytics_auth_token") || sessionStorage.getItem("nspace_pending_payouts_token") || "";
    }
    function showGate(msg) {
      contentEl.classList.add("hidden");
      gateEl.classList.remove("hidden");
      gateEl.textContent = msg;
      statusEl.textContent = "";
    }

    /* ---------- tooltip ---------- */
    function showTip(html, ev) {
      tipEl.innerHTML = html;
      tipEl.style.display = "block";
      var pad = 14, w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      var x = ev.pageX + pad, y = ev.pageY - h - pad;
      if (x + w > window.scrollX + document.documentElement.clientWidth - 8) x = ev.pageX - w - pad;
      if (y < window.scrollY + 8) y = ev.pageY + pad;
      tipEl.style.left = x + "px";
      tipEl.style.top = y + "px";
    }
    function hideTip() { tipEl.style.display = "none"; }

    /* ---------- charts ---------- */
    function niceMax(v) {
      if (v <= 0) return 1;
      var p = Math.pow(10, Math.floor(Math.log10(v)));
      var steps = [1, 2, 2.5, 5, 10];
      for (var i = 0; i < steps.length; i++) if (steps[i] * p >= v) return steps[i] * p;
      return 10 * p;
    }
    /**
     * Columns from a shared baseline. series: [{key, color, label}], stacked bottom-up.
     * rows: [{label, tip, values: {key: number}}].
     */
    function columnChart(el, rows, series, opts) {
      opts = opts || {};
      var W = 640, H = 220, L = 38, R = 6, T = 10, B = 24;
      var pw = W - L - R, ph = H - T - B;
      var max = 0;
      rows.forEach(function (r) {
        var s = 0;
        series.forEach(function (se) { s += Number(r.values[se.key]) || 0; });
        if (s > max) max = s;
      });
      max = niceMax(max);
      var n = Math.max(1, rows.length);
      var band = pw / n;
      var bw = Math.max(2, Math.min(24, band * 0.7));
      var svg = "<svg viewBox='0 0 " + W + " " + H + "' role='img' aria-label='" + esc(opts.aria || "") + "'>";
      for (var g = 0; g <= 4; g++) {
        var gv = (max / 4) * g;
        var gy = T + ph - (gv / max) * ph;
        svg += "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + gy + "' y2='" + gy + "' stroke='var(--grid)' stroke-width='1'/>";
        svg += "<text class='axis' x='" + (L - 6) + "' y='" + (gy + 3) + "' text-anchor='end'>" + esc(opts.fmtAxis ? opts.fmtAxis(gv) : fmtCompact(gv)) + "</text>";
      }
      var labelEvery = Math.max(1, Math.ceil(n / 10));
      rows.forEach(function (r, i) {
        var cx = L + band * i + band / 2;
        var x = cx - bw / 2;
        var y = T + ph;
        var segs = series.filter(function (se) { return (Number(r.values[se.key]) || 0) > 0; });
        segs.forEach(function (se, si) {
          var v = Number(r.values[se.key]) || 0;
          var h = (v / max) * ph;
          var top = si === segs.length - 1;
          var gap = si > 0 ? 2 : 0;
          var hh = Math.max(0, h - gap);
          y -= h;
          if (hh <= 0) return;
          if (top && hh > 4) {
            var rr = 4;
            svg += "<path fill='" + se.color + "' d='M" + x + "," + (y + gap + hh) + " V" + (y + rr) + " Q" + x + "," + y + " " + (x + rr) + "," + y + " H" + (x + bw - rr) + " Q" + (x + bw) + "," + y + " " + (x + bw) + "," + (y + rr) + " V" + (y + hh) + " Z'/>";
          } else {
            svg += "<rect fill='" + se.color + "' x='" + x + "' y='" + y + "' width='" + bw + "' height='" + hh + "'/>";
          }
        });
        if (i % labelEvery === 0 || n <= 12) {
          svg += "<text class='axis' x='" + cx + "' y='" + (H - 6) + "' text-anchor='middle'>" + esc(r.label) + "</text>";
        }
        svg += "<rect class='hit' data-i='" + i + "' x='" + (L + band * i) + "' y='" + T + "' width='" + band + "' height='" + ph + "' fill='transparent'/>";
      });
      svg += "<line x1='" + L + "' x2='" + (W - R) + "' y1='" + (T + ph) + "' y2='" + (T + ph) + "' stroke='#3a475c' stroke-width='1'/>";
      svg += "</svg>";
      el.innerHTML = svg;
      el.querySelectorAll(".hit").forEach(function (h) {
        h.addEventListener("mousemove", function (ev) {
          var r = rows[Number(h.getAttribute("data-i"))];
          h.setAttribute("fill", "rgba(255,255,255,0.04)");
          showTip(r.tip, ev);
        });
        h.addEventListener("mouseleave", function () { h.setAttribute("fill", "transparent"); hideTip(); });
      });
    }

    var HEAT = ["#0e3d7e", "#0f4a96", "#1757ac", "#1b64be", "#2370cd", "#257de0", "#338ced", "#519ced", "#6aabf1", "#84b9f3"];
    function heatColor(v, max) {
      if (!v || !max) return "var(--surface-2)";
      var i = Math.min(HEAT.length - 1, Math.floor((v / max) * (HEAT.length - 1) + 0.0001));
      return HEAT[i];
    }
    function renderHeat(el, heat, days) {
      var names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      var order = [1, 2, 3, 4, 5, 6, 0];
      var max = 0;
      heat.forEach(function (row) { row.forEach(function (v) { if (v > max) max = v; }); });
      var html = "<div class='heat' role='img' aria-label='Average players by weekday and UTC hour'><span></span>";
      for (var h = 0; h < 24; h++) html += "<span class='hl'>" + (h % 3 === 0 ? h : "") + "</span>";
      var best = { v: -1 };
      order.forEach(function (wd) {
        html += "<span class='rl'>" + names[wd] + "</span>";
        for (var hh = 0; hh < 24; hh++) {
          var v = heat[wd][hh];
          if (v > best.v) best = { v: v, wd: wd, h: hh };
          html += "<span class='c' data-wd='" + wd + "' data-h='" + hh + "' style='background:" + heatColor(v, max) + "'></span>";
        }
      });
      html += "</div>";
      html += "<div class='scale'><span>0</span><span class='bar' style='background:linear-gradient(90deg," + HEAT.join(",") + ")'></span><span>" + max + " players</span>";
      if (best.v > 0) html += "<span style='margin-left:auto'>Busiest: " + names[best.wd] + " " + String(best.h).padStart(2, "0") + ":00 UTC</span>";
      html += "</div>";
      el.innerHTML = html;
      el.querySelectorAll(".c").forEach(function (c) {
        c.addEventListener("mousemove", function (ev) {
          var wd = Number(c.getAttribute("data-wd")), h = Number(c.getAttribute("data-h"));
          showTip("<b>" + names[wd] + " " + String(h).padStart(2, "0") + ":00–" + String(h).padStart(2, "0") + ":59 UTC</b><span class='k'>Avg players</span> " + heat[wd][h], ev);
        });
        c.addEventListener("mouseleave", hideTip);
      });
      return best;
    }

    /* ---------- tiles ---------- */
    function delta(cur, prev, goodUp) {
      if (prev == null || cur == null) return "";
      cur = Number(cur); prev = Number(prev);
      if (!prev && !cur) return "<span class='delta flat'>no change</span>";
      if (!prev) return "<span class='delta flat'>new</span>";
      var d = Math.round(((cur - prev) / prev) * 100);
      if (d === 0) return "<span class='delta flat'>±0%</span>";
      var good = goodUp === false ? d < 0 : d > 0;
      return "<span class='delta " + (good ? "up" : "down") + "'>" + (d > 0 ? "▲ +" : "▼ ") + d + "%</span>";
    }
    function tile(label, value, cur, prev, meta, goodUp) {
      return "<div class='tile'><div class='lab'>" + esc(label) + "</div><div class='val'>" + value + "</div><div class='meta'>" +
        delta(cur, prev, goodUp) + (meta ? "<span>" + meta + "</span>" : "") + "</div></div>";
    }

    /* ---------- community card ---------- */
    function cardModel(d, best) {
      var t = d.totals;
      var top = d.rooms[0];
      var names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      return {
        period: periodLabel(d.from, d.to),
        stats: [
          ["Players", fmtInt(t.players), t.players, d.previous.totals.players],
          ["New players", fmtInt(t.newPlayers), t.newPlayers, d.previous.totals.newPlayers],
          ["Hours played", fmtHours(t.activeMs), t.activeMs, d.previous.totals.activeMs],
          ["NIM paid out", fmtNim(t.payoutNim), Number(t.payoutNim), Number(d.previous.totals.payoutNim)],
          ["Blocks mined", fmtCompact(t.blocksMined), t.blocksMined, d.previous.totals.blocksMined],
          ["Things built", fmtCompact(t.buildActions), t.buildActions, d.previous.totals.buildActions],
          ["Chat messages", fmtCompact(t.chats), t.chats, d.previous.totals.chats],
          ["Most online at once", fmtInt(t.peakActive), t.peakActive, d.previous.totals.peakActive],
        ],
        topRoom: top ? top.roomId : null,
        busiest: !best || best.v <= 0
          ? null
          : d.days === 1
            ? "around " + String(best.h).padStart(2, "0") + ":00 UTC"
            : d.days < 14
              ? names[best.wd] + " around " + String(best.h).padStart(2, "0") + ":00 UTC"
              : names[best.wd] + "s around " + String(best.h).padStart(2, "0") + ":00 UTC",
        prevSpan: d.days,
      };
    }
    function pctChange(cur, prev) {
      if (!prev) return null;
      return Math.round(((cur - prev) / prev) * 100);
    }
    function renderCard(m) {
      var html = "<div class='ch'><div class='brandline'>Nimiq <span>Space</span></div><div class='period'>" + esc(m.period) + "</div></div><div class='big'>";
      m.stats.forEach(function (s) { html += "<div><b>" + esc(s[1]) + "</b><span>" + esc(s[0]) + "</span></div>"; });
      html += "</div><div class='foot'>";
      if (m.topRoom) html += "<span>Busiest room: <b>" + esc(m.topRoom) + "</b></span>";
      if (m.busiest) html += "<span>Peak time: <b>" + esc(m.busiest) + "</b></span>";
      html += "</div>";
      document.getElementById("ccard").innerHTML = html;
    }
    function cardText(m) {
      var lines = ["Nimiq Space · " + m.period, ""];
      m.stats.forEach(function (s) {
        var c = pctChange(s[2], s[3]);
        var tail = c == null || c === 0 ? "" : " (" + (c > 0 ? "+" : "") + c + "%)";
        lines.push("• " + s[0] + ": " + s[1] + tail);
      });
      if (m.topRoom) lines.push("• Busiest room: " + m.topRoom);
      if (m.busiest) lines.push("• Peak time: " + m.busiest);
      lines.push("");
      lines.push("Changes are vs the previous " + (m.prevSpan === 1 ? "day" : m.prevSpan + " days") + ".");
      return lines.join("\\n");
    }
    function cardPng(m) {
      var W = 1200, H = 675;
      var c = document.createElement("canvas");
      c.width = W; c.height = H;
      var g = c.getContext("2d");
      var bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#1a2333"); bg.addColorStop(1, "#0f1520");
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      var glow = g.createRadialGradient(W, 0, 0, W, 0, 700);
      glow.addColorStop(0, "rgba(252,135,2,0.28)"); glow.addColorStop(1, "rgba(252,135,2,0)");
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
      var font = getComputedStyle(document.body).fontFamily || "sans-serif";
      g.textBaseline = "alphabetic";
      g.font = "800 44px " + font;
      g.fillStyle = "#ffffff"; g.fillText("NIMIQ", 72, 110);
      var w1 = g.measureText("NIMIQ ").width;
      g.fillStyle = "#fc8702"; g.fillText("SPACE", 72 + w1, 110);
      g.font = "500 28px " + font; g.fillStyle = "#9fb0c7";
      g.fillText(m.period, 72, 158);
      var cols = 4, cw = (W - 144) / cols;
      m.stats.forEach(function (s, i) {
        var x = 72 + (i % cols) * cw, y = 290 + Math.floor(i / cols) * 170;
        g.font = "700 64px " + font; g.fillStyle = "#e6edf3"; g.fillText(s[1], x, y);
        g.font = "500 24px " + font; g.fillStyle = "#9fb0c7"; g.fillText(s[0], x, y + 40);
      });
      g.font = "500 24px " + font; g.fillStyle = "#9fb0c7";
      var foot = [];
      if (m.topRoom) foot.push("Busiest room: " + m.topRoom);
      if (m.busiest) foot.push("Peak time: " + m.busiest);
      g.fillText(foot.join("   ·   "), 72, H - 60);
      return c;
    }

    /* ---------- players table ---------- */
    var PCOLS = [
      { k: "displayName", l: "Player", cls: "l" },
      { k: "activeMs", l: "Active", f: function (r) { return fmtDur(r.activeMs); } },
      { k: "daysActive", l: "Days" },
      { k: "sessions", l: "Sessions" },
      { k: "payoutNim", l: "NIM", f: function (r) { return fmtInt(Number(r.payoutNim)); }, num: true },
      { k: "blocksMined", l: "Mined", f: function (r) { return fmtInt(r.blocksMined); } },
      { k: "buildActions", l: "Built", f: function (r) { return fmtInt(r.buildActions); } },
      { k: "chats", l: "Chats", f: function (r) { return fmtInt(r.chats); } },
      { k: "firstSeen", l: "First seen", cls: "l" },
      { k: "shortStay", l: "Short stay", f: function (r) { return r.shortStay == null ? "–" : r.shortStay + "%"; } },
    ];
    var identCache = {};
    function renderPlayers() {
      var d = state.data;
      var rows = d.players.slice();
      var col = PCOLS.filter(function (c) { return c.k === state.sortKey; })[0] || PCOLS[1];
      rows.sort(function (a, b) {
        var va = a[col.k], vb = b[col.k];
        if (col.num) { va = Number(va); vb = Number(vb); }
        if (typeof va === "string" || typeof vb === "string") return String(va || "").localeCompare(String(vb || "")) * state.sortDir;
        return ((va || 0) - (vb || 0)) * state.sortDir;
      });
      var limit = state.showAll ? rows.length : 15;
      var html = "<thead><tr>";
      PCOLS.forEach(function (c) {
        var sorted = c.k === state.sortKey;
        html += "<th class='" + (c.cls || "") + "' data-k='" + c.k + "'" + (sorted ? " aria-sort='" + (state.sortDir < 0 ? "descending" : "ascending") + "'" : "") + ">" + esc(c.l) + (sorted ? (state.sortDir < 0 ? " ↓" : " ↑") : "") + "</th>";
      });
      html += "</tr></thead><tbody>";
      rows.slice(0, limit).forEach(function (r) {
        var name = esc(r.displayName || r.walletId);
        var who = "<span class='who' title='" + esc(r.walletId) + "'><span class='ph' data-ident='" + esc(r.walletId) + "'></span><span>" + name + "</span></span>";
        if (r.profilePath) who = "<a href='" + esc(r.profilePath) + "'>" + who + "</a>";
        if (r.isNew) who += "<span class='badge'>new</span>";
        if (r.pay) who += "<span class='badge'>Pay</span>";
        html += "<tr>";
        PCOLS.forEach(function (c, i) {
          var v = i === 0 ? who : c.f ? c.f(r) : esc(r[c.k] == null ? "–" : r[c.k]);
          html += "<td class='" + (c.cls || "") + "'>" + v + "</td>";
        });
        html += "</tr>";
      });
      html += "</tbody>";
      var t = document.getElementById("ptable");
      t.innerHTML = html;
      t.querySelectorAll("th").forEach(function (th) {
        th.addEventListener("click", function () {
          var k = th.getAttribute("data-k");
          if (state.sortKey === k) state.sortDir = -state.sortDir;
          else { state.sortKey = k; state.sortDir = k === "displayName" || k === "firstSeen" ? 1 : -1; }
          renderPlayers();
        });
      });
      var more = document.getElementById("pmore");
      more.classList.toggle("hidden", state.showAll || rows.length <= 15);
      more.textContent = "Show all " + rows.length;
      hydrateIdenticons(t);
    }
    document.getElementById("pmore").addEventListener("click", function () { state.showAll = true; renderPlayers(); });
    function hydrateIdenticons(root) {
      var els = Array.prototype.slice.call(root.querySelectorAll("[data-ident]"));
      var i = 0;
      function next() {
        if (i >= els.length) return;
        var el = els[i++];
        var w = el.getAttribute("data-ident");
        var put = function (src) {
          if (!src) return;
          var img = document.createElement("img");
          img.src = src; img.alt = "";
          el.replaceWith(img);
        };
        if (identCache[w]) { put(identCache[w]); next(); return; }
        fetch("/api/identicon/" + encodeURIComponent(w))
          .then(function (r) { return r.ok ? r.json() : {}; })
          .then(function (j) { identCache[w] = String(j.identicon || ""); put(identCache[w]); })
          .catch(function () {})
          .then(next);
      }
      for (var k = 0; k < 4; k++) next();
    }

    /* ---------- main render ---------- */
    function hbars(el, rows) {
      var max = 0;
      rows.forEach(function (r) { if (r.v > max) max = r.v; });
      el.innerHTML = rows.map(function (r) {
        return "<span class='name' title='" + esc(r.name) + "'>" + esc(r.name) + "</span><span class='track'><span class='fill' style='display:block;width:" + (max ? (r.v / max) * 100 : 0) + "%'></span></span><span class='num'>" + r.label + "</span><span class='num2'>" + (r.label2 || "") + "</span>";
      }).join("") || "<span class='name'>No data</span>";
    }

    function render(d) {
      var t = d.totals, p = d.previous.totals;
      var spanTxt = d.days === 1 ? "previous day" : "previous " + d.days + " days";
      var live = d.to >= utcDay(Date.now());
      statusEl.textContent = periodLabel(d.from, d.to) + " · deltas vs " + spanTxt + (live ? " (today is still running, so it trails)" : "") + " · updated " + new Date(d.generatedAt).toISOString().slice(11, 16) + " UTC";

      var payShare = pct(t.payPlayers, t.players);
      var r1 = d.retention.nextDay, r7 = d.retention.within7Days;
      var tiles = "";
      tiles += tile("Players", fmtInt(t.players), t.players, p.players, t.guests ? "+" + fmtInt(t.guests) + " guests" : "");
      tiles += tile("New players", fmtInt(t.newPlayers), t.newPlayers, p.newPlayers, pct(t.newPlayers, t.players) != null ? pct(t.newPlayers, t.players) + "% of players" : "");
      tiles += tile("Returning players", fmtInt(t.returningPlayers), t.returningPlayers, p.returningPlayers, "");
      tiles += tile("Avg players per day", String(t.avgDailyPlayers), t.avgDailyPlayers, p.avgDailyPlayers, "");
      tiles += tile("Most online at once", fmtInt(t.peakActive), t.peakActive, p.peakActive, t.peakAt ? new Date(t.peakAt).toISOString().slice(0, 16).replace("T", " ") : "");
      tiles += tile("Hours played", fmtHours(t.activeMs), t.activeMs, p.activeMs, "");
      tiles += tile("Avg active time per player", fmtDur(t.avgActiveMsPerPlayer), t.avgActiveMsPerPlayer, p.avgActiveMsPerPlayer, "");
      tiles += tile("Avg session length", fmtDur(t.avgSessionMs), t.avgSessionMs, p.avgSessionMs, fmtInt(t.sessions) + " sessions");
      tiles += tile("NIM paid out", fmtNim(t.payoutNim), Number(t.payoutNim), Number(p.payoutNim), fmtInt(t.payoutRecipients) + " players · " + fmtCompact(t.payouts) + " tx");
      tiles += tile("Blocks mined", fmtCompact(t.blocksMined), t.blocksMined, p.blocksMined, "");
      tiles += tile("Things built", fmtCompact(t.buildActions), t.buildActions, p.buildActions, t.designsPublished ? fmtInt(t.designsPublished) + " designs published" : "");
      tiles += tile("Chat messages", fmtCompact(t.chats), t.chats, p.chats, "");
      tiles += tile("Came back next day", r1.cohort ? pct(r1.returned, r1.cohort) + "%" : "–", null, null, r1.cohort ? fmtInt(r1.returned) + " of " + fmtInt(r1.cohort) + " new" : "no finished cohort yet");
      tiles += tile("Came back within 7 days", r7.cohort ? pct(r7.returned, r7.cohort) + "%" : "–", null, null, r7.cohort ? fmtInt(r7.returned) + " of " + fmtInt(r7.cohort) + " new" : "needs 7 days of history");
      tiles += tile("Nimiq Pay players", payShare != null ? payShare + "%" : "–", t.payPlayers, p.payPlayers, fmtInt(t.payPlayers) + " players");
      if (t.deadLetters) tiles += tile("Failed payouts", "⚠ " + fmtInt(t.deadLetters), t.deadLetters, p.deadLetters, "dead letters", false);
      document.getElementById("tiles").innerHTML = tiles;

      var heatBest = renderHeat(document.getElementById("heat"), d.heatmap, d.days);

      var single = d.days === 1;
      document.getElementById("playersTitle").textContent = single ? "Players by hour" : "Players per day";
      document.getElementById("playersSub").textContent = single ? "Distinct players active in each UTC hour." : "Signed-in wallets each UTC day, split by first-ever visit.";
      document.getElementById("playersLegend").classList.toggle("hidden", single);
      if (single) {
        var wd = new Date(dayMs(d.from)).getUTCDay();
        columnChart(document.getElementById("playersChart"), d.heatmap[wd].map(function (v, h) {
          return { label: h % 3 === 0 ? String(h) : "", values: { a: v }, tip: "<b>" + String(h).padStart(2, "0") + ":00 UTC</b><span class='k'>Players</span> " + v };
        }), [{ key: "a", color: "var(--series-1)" }], { aria: "Players by hour" });
      } else {
        columnChart(document.getElementById("playersChart"), d.daily.map(function (r) {
          var ret = r.players - r.newPlayers;
          return {
            label: fmtDayLabel(r.day),
            values: { ret: ret, nw: r.newPlayers },
            tip: "<b>" + esc(fmtDayLabel(r.day)) + "</b><div><i style='background:var(--series-1)'></i><span class='k'>Returning</span> " + ret + "</div><div><i style='background:var(--series-2)'></i><span class='k'>New</span> " + r.newPlayers + "</div><div><span class='k'>Total</span> " + r.players + "</div>",
          };
        }), [{ key: "ret", color: "var(--series-1)" }, { key: "nw", color: "var(--series-2)" }], { aria: "Players per day" });
      }
      columnChart(document.getElementById("hoursChart"), d.daily.map(function (r) {
        return { label: fmtDayLabel(r.day), values: { h: hours(r.activeMs) }, tip: "<b>" + esc(fmtDayLabel(r.day)) + "</b><span class='k'>Hours played</span> " + fmtHours(r.activeMs) };
      }), [{ key: "h", color: "var(--series-1)" }], { aria: "Hours played per day" });
      columnChart(document.getElementById("nimChart"), d.daily.map(function (r) {
        return { label: fmtDayLabel(r.day), values: { n: Number(r.payoutNim) }, tip: "<b>" + esc(fmtDayLabel(r.day)) + "</b><span class='k'>NIM paid out</span> " + fmtInt(Number(r.payoutNim)) };
      }), [{ key: "n", color: "var(--series-1)" }], { aria: "NIM paid out per day" });

      hbars(document.getElementById("rooms"), d.rooms.slice(0, 10).map(function (r) {
        return { name: r.roomId, v: r.activeMs, label: fmtHours(r.activeMs) + " h", label2: fmtInt(r.players) };
      }));
      var eng = [];
      if (r1.cohort) eng.push({ name: "Next-day return", v: pct(r1.returned, r1.cohort), label: pct(r1.returned, r1.cohort) + "%", label2: r1.returned + "/" + r1.cohort });
      if (r7.cohort) eng.push({ name: "Return within 7 days", v: pct(r7.returned, r7.cohort), label: pct(r7.returned, r7.cohort) + "%", label2: r7.returned + "/" + r7.cohort });
      if (t.players && d.days > 1) eng.push({ name: "Daily share of players", v: Math.round((t.avgDailyPlayers / t.players) * 100), label: Math.round((t.avgDailyPlayers / t.players) * 100) + "%", label2: "stickiness" });
      if (t.players && d.days > 1) eng.push({ name: "Played on 2+ days", v: pct(t.multiDayPlayers, t.players), label: pct(t.multiDayPlayers, t.players) + "%", label2: t.multiDayPlayers + "/" + t.players });
      if (t.players) eng.push({ name: "Signed in with Pay", v: payShare, label: payShare + "%", label2: t.payPlayers + "/" + t.players });
      hbars(document.getElementById("engage"), eng.map(function (e) { e.v = e.v || 0; return e; }));

      var L = d.lifespan;
      var lifeEl = document.getElementById("lifespan");
      if (!L || !L.cohort) {
        lifeEl.innerHTML = "<span class='name'>No new players old enough yet</span>";
        document.getElementById("lifeNote").textContent = L ? "A new player counts once their first day is " + L.settleDays + " days old." : "";
      } else {
        hbars(lifeEl, [
          { name: "Short stay", v: L.shortStays, label: pct(L.shortStays, L.cohort) + "%", label2: fmtInt(L.shortStays) },
          { name: "One day", v: L.oneDay, label: pct(L.oneDay, L.cohort) + "%", label2: fmtInt(L.oneDay) },
          { name: "Up to a week", v: L.upToWeek, label: pct(L.upToWeek, L.cohort) + "%", label2: fmtInt(L.upToWeek) },
          { name: "Longer", v: L.longer, label: pct(L.longer, L.cohort) + "%", label2: fmtInt(L.longer) },
        ]);
        document.getElementById("lifeNote").textContent =
          "Short stay: one day, under 15 minutes active, not back for " + L.settleDays + "+ days. " +
          "Those players mined " + fmtInt(L.shortStayBlocksMined) + " blocks and were sent " + fmtInt(Number(L.shortStayPayoutNim)) + " NIM. " +
          "Out of " + fmtInt(L.cohort) + " new players whose first day is at least " + L.settleDays + " days old.";
      }

      renderPlayers();

      var dh = "<thead><tr><th class='l'>Day</th><th>Players</th><th>New</th><th>Sessions</th><th>Hours</th><th>NIM paid</th><th>Mined</th><th>Built</th><th>Chats</th><th>Peak</th></tr></thead><tbody>";
      d.daily.slice().reverse().forEach(function (r) {
        dh += "<tr><td class='l'>" + r.day + "</td><td>" + fmtInt(r.players) + "</td><td>" + fmtInt(r.newPlayers) + "</td><td>" + fmtInt(r.sessions) + "</td><td>" + fmtHours(r.activeMs) + "</td><td>" + fmtInt(Number(r.payoutNim)) + "</td><td>" + fmtInt(r.blocksMined) + "</td><td>" + fmtInt(r.buildActions) + "</td><td>" + fmtInt(r.chats) + "</td><td>" + fmtInt(r.peakActive) + "</td></tr>";
      });
      document.getElementById("dtable").innerHTML = dh + "</tbody>";

      var m = cardModel(d, heatBest);
      renderCard(m);
      state.card = m;

      document.getElementById("notes").innerHTML =
        "<b>How these are counted.</b> Players are signed-in wallets; guests are counted separately. " +
        "New players had their first-ever sign-in in this range" + (d.dataStart ? " (history starts " + esc(d.dataStart) + ")" : "") + ". " +
        "Hours played add up time between actions, with gaps capped at 5 minutes so idle time does not count. " +
        "Most online at once is the most distinct players active within one 5-minute window. " +
        "Things built counts placing, painting, moving and removing world pieces. " +
        "Return rates only include new players whose next day (or 7 days) has already ended. " +
        "Short stay (players table) is 0–100%: higher for fewer days signed in, less active time, nothing besides mining, and no visit since.";
    }

    document.getElementById("copyText").addEventListener("click", function () {
      if (!state.card) return;
      var txt = cardText(state.card);
      var st = document.getElementById("copyState");
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject())
        .then(function () { st.textContent = "Copied."; })
        .catch(function () { st.textContent = "Copy failed. Select the card text instead."; });
    });
    document.getElementById("saveImg").addEventListener("click", function () {
      if (!state.card) return;
      var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      ready.then(function () {
        var c = cardPng(state.card);
        var a = document.createElement("a");
        a.download = "nimiq-space-" + state.data.from + (state.data.from === state.data.to ? "" : "_" + state.data.to) + ".png";
        a.href = c.toDataURL("image/png");
        a.click();
      });
    });

    var loadSeq = 0;
    function load() {
      var r = readRange();
      document.querySelectorAll("[data-range]").forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-range") === r.key ? "true" : "false");
      });
      document.getElementById("fromIn").value = r.from;
      document.getElementById("toIn").value = r.to;
      var token = readToken();
      if (!token) { showGate("Sign in with an analytics wallet to see this page."); return; }
      if (typeof window.__nsMainSiteJwtExpired === "function" && window.__nsMainSiteJwtExpired(token)) {
        showGate("Your session has expired. Sign in again.");
        return;
      }
      var seq = ++loadSeq;
      statusEl.textContent = "Loading " + periodLabel(r.from, r.to) + "…";
      contentEl.classList.add("skeleton");
      fetch("/api/analytics/v2/stats?from=" + r.from + "&to=" + r.to, {
        headers: { authorization: "Bearer " + token },
        cache: "no-store",
      })
        .then(function (resp) {
          if (resp.status === 401) throw new Error("Your session has expired. Sign in again.");
          if (resp.status === 403) throw new Error("This wallet does not have analytics access.");
          if (resp.status === 503) throw new Error("The analytics service is not reachable right now.");
          if (!resp.ok) throw new Error("Request failed (" + resp.status + ").");
          return resp.json();
        })
        .then(function (d) {
          if (seq !== loadSeq) return;
          state.data = d;
          state.showAll = false;
          gateEl.classList.add("hidden");
          contentEl.classList.remove("hidden", "skeleton");
          if (r.all) {
            document.getElementById("fromIn").value = d.from;
          }
          render(d);
        })
        .catch(function (e) {
          if (seq !== loadSeq) return;
          contentEl.classList.remove("skeleton");
          showGate(e && e.message ? e.message : "Request failed.");
        });
    }
    load();
  })();
  </script>
</body>
</html>`;
}
