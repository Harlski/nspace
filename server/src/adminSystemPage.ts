import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/system` (data loaded via `GET /api/admin/system/snapshot`). */
export function adminSystemPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>System - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    .mono { font-size: 0.84rem; }
    .sys-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr)); gap: 0.55rem; margin: 0.75rem 0 1rem; }
    .sys-card {
      background: #0f1622;
      border: 1px solid #263348;
      border-radius: 8px;
      padding: 0.55rem 0.65rem;
    }
    .sys-card label { display: block; font-size: 0.68rem; color: #6b7d95; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 0.2rem; }
    .sys-card .val { font-size: 1.05rem; font-weight: 600; color: #e6edf3; font-variant-numeric: tabular-nums; }
    .sys-section { margin-bottom: 1.25rem; padding-bottom: 1rem; border-bottom: 1px solid #283244; }
    .sys-section h2 { margin: 0 0 0.45rem; font-size: 0.95rem; color: #c8d4e4; font-weight: 600; }
    .sys-status-head { display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.45rem; flex-wrap: wrap; }
    .sys-status-head h2 { margin: 0; }
    .sys-status-dot { width: 0.65rem; height: 0.65rem; border-radius: 50%; flex-shrink: 0; }
    .sys-status-dot--ok { background: #34d399; box-shadow: 0 0 0 2px rgba(52, 211, 153, 0.28); }
    .sys-status-dot--warn { background: #fbbf24; box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.28); }
    .sys-status-dot--error { background: #f87171; box-shadow: 0 0 0 2px rgba(248, 113, 113, 0.28); }
    .sys-status-dot--off { background: #4b5563; }
    .sys-status-label { font-size: 0.78rem; color: #8b9cb3; font-weight: 500; }
    .sys-logs-hint { margin-top: 0.35rem; }
    .sys-logs-hint code { user-select: all; }
    .sys-hint { font-size: 0.76rem; color: #6b7d95; margin: 0 0 0.5rem; max-width: 52rem; line-height: 1.45; }
    .chart-block { display: flex; align-items: flex-start; gap: 0.35rem; margin-bottom: 0.5rem; }
    .chart-axis {
      display: flex; flex-direction: column; justify-content: space-between;
      align-items: flex-end; flex-shrink: 0; min-width: 2.8rem; max-width: 4rem;
      height: 140px; padding: 0.05rem 0.15rem 0.15rem 0; box-sizing: border-box;
      font-size: 0.64rem; line-height: 1.1; color: #6b7d95; font-variant-numeric: tabular-nums;
    }
    .chart-axis span { display: block; text-align: right; }
    .chart-cols {
      display: grid; gap: 2px; align-items: end; height: 140px; flex: 1; min-width: 0;
      margin-bottom: 0.15rem;
    }
    .chart-cols .col {
      height: 100%; background: #202a3a; border-radius: 3px 3px 0 0; position: relative; min-width: 0;
    }
    .chart-cols .col .in {
      position: absolute; left: 0; right: 0; bottom: 0;
      background: linear-gradient(180deg, #5aa0ff, #7dd3fc); border-radius: 3px 3px 0 0; min-height: 2px;
    }
    .chart-cols.chart-cols--mem .col .in {
      background: linear-gradient(180deg, #a78bfa, #c4b5fd);
    }
    .sys-log-wrap {
      max-height: min(50vh, 420px); overflow: auto; border: 1px solid #263348; border-radius: 6px;
      background: #0a0f18; padding: 0.4rem 0.5rem;
    }
    .sys-log-line { font-size: 0.78rem; line-height: 1.45; color: #b8c5d9; border-bottom: 1px solid #1c2636; padding: 0.22rem 0; word-break: break-word; }
    .sys-log-line:last-child { border-bottom: 0; }
    .sys-log-line time { color: #5a6d88; margin-right: 0.45rem; font-variant-numeric: tabular-nums; }
    .sys-log-line.sys-log--warn { color: #fcd34d; }
    .sys-log-line.sys-log--error { color: #f87171; }
    .err { color: #f87171; }
    .sys-actions { margin: 0.5rem 0 0.75rem; display: flex; gap: 0.45rem; flex-wrap: wrap; align-items: center; }
    .sys-actions button {
      background: var(--ms-accent); color: #eef6ff; border: 1px solid var(--ms-accent-hover-border);
      border-radius: 6px; padding: 0.35rem 0.65rem; cursor: pointer; font: inherit; font-size: 0.82rem;
    }
    .sys-actions label { font-size: 0.78rem; color: #8b9cb3; display: inline-flex; align-items: center; gap: 0.35rem; }
    #panel.sys-panel { max-width: 56rem; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("system")}
  <h1 class="ms-doc-title">System</h1>
  <div id="panel" class="ms-panel mono sys-panel">Loading…</div>
  <script>
    var AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];
    function readAuthToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") {
        window.__nsHydrateMainSiteAuth();
      }
      for (var i = 0; i < AUTH_KEYS.length; i++) {
        var t = sessionStorage.getItem(AUTH_KEYS[i]);
        if (t) return t;
      }
      return "";
    }
    function esc(s) {
      return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/"/g, "&quot;");
    }
    function num(v, d) {
      var n = Number(v);
      if (!Number.isFinite(n)) return "-";
      return n.toFixed(d);
    }
    function utcTime(t) {
      try {
        return new Date(t).toISOString().slice(11, 19) + "Z";
      } catch {
        return "-";
      }
    }
    function recordingSummary(recording, profiles) {
      if (!recording || !recording.last) return "";
      var count = recording.last.stalls;
      var text = esc(utcTime(recording.last.t)) + " · " +
        (count ? count + (count === 1 ? " stall" : " stalls") : "no stalls");
      if (count && profiles && profiles.length) {
        var worst = profiles.reduce(function (a, b) { return b.delayMs > a.delayMs ? b : a; });
        var top = worst.hotStacks[0];
        text += " · worst " + esc(num(worst.delayMs, 0)) + " ms · " +
          esc(top ? top.stack + " (" + top.samples + "/" + worst.samples + " samples)"
            : "no server function identified");
      }
      return "<p class='sys-hint'><strong>Last recording</strong> " + text + "</p>";
    }
    function recordButton(recording, now) {
      var left = recording && recording.endsAt ? Math.max(1, Math.ceil((recording.endsAt - now) / 1000)) : 0;
      return "<button type='button' id='sys-record'" + (left ? " disabled" : "") + ">" +
        (left ? "Recording, " + left + " s left" : "Record stalls for 60 s") + "</button>";
    }
    async function startRecording() {
      var btn = document.getElementById("sys-record");
      btn.disabled = true;
      try {
        var r = await fetch("/api/admin/system/cpu-recording", {
          method: "POST",
          headers: { authorization: "Bearer " + readAuthToken() },
          cache: "no-store",
        });
        if (!r.ok) {
          btn.textContent = "Could not start recording";
          return;
        }
        await load();
      } catch (e) {
        btn.textContent = "Network error";
      }
    }
    function worldSaveSummary(samples) {
      if (!samples || !samples.length) return "";
      var latest = samples[samples.length - 1];
      var reasons = Object.keys(latest.reasons).map(function (key) {
        return key + " × " + latest.reasons[key];
      }).join(", ");
      var detail = latest.ok
        ? " · game thread " + num(latest.snapshotMs, 1) + " ms · serialization " +
          num(latest.serializeMs, 1) + " ms · disk " + num(latest.diskMs, 1) + " ms"
        : " · failed, retry scheduled";
      return "<p class='sys-hint'><strong>Last world save</strong> " +
        esc(utcTime(latest.t)) + " · " + (latest.full ? "full" : "scoped") +
        " · " + esc(reasons) + esc(detail) + "</p>";
    }
    function barChartHtml(points, key, colorClass) {
      if (!points || !points.length) {
        return "<p class='sys-hint'>No samples yet - charts fill every 5s while this page is open.</p>";
      }
      var vals = points.map(function (p) { return Number(p[key]) || 0; });
      var vmax = Math.max.apply(null, vals.concat([1]));
      var hi = vmax;
      var lo = 0;
      var cols = points
        .map(function (p) {
          var v = Number(p[key]) || 0;
          var pct = Math.max(2, Math.round((v / hi) * 100));
          return "<div class='col'><div class='in' style='height:" + pct + "%'></div></div>";
        })
        .join("");
      var axis =
        "<div class='chart-axis'><span>" +
        num(hi, 1) +
        "</span><span>" +
        num((hi + lo) / 2, 1) +
        "</span><span>0</span></div>";
      var colClass = "chart-cols" + (colorClass ? " " + colorClass : "");
      return (
        "<div class='chart-block'>" +
        axis +
        "<div class='" +
        esc(colClass) +
        "' style='grid-template-columns:repeat(" +
        points.length +
        ",1fr)'>" +
        cols +
        "</div></div>"
      );
    }
    function renderLog(logs) {
      if (!logs || !logs.length) {
        return "<p class='sys-hint'>No diagnostic lines yet (enable <code class='mono'>WS_METRICS_INTERVAL_MS</code> for WebSocket summaries).</p>";
      }
      return (
        "<div class='sys-log-wrap'>" +
        logs
          .slice()
          .reverse()
          .map(function (row) {
            var lv = String(row.level || "info");
            var cls = lv === "warn" ? " sys-log--warn" : lv === "error" ? " sys-log--error" : "";
            return (
              "<div class='sys-log-line" +
              cls +
              "'><time>" +
              esc(utcTime(row.t)) +
              "</time><span class='mono'>" +
              esc(lv) +
              "</span> - " +
              esc(String(row.msg || "")) +
              "</div>"
            );
          })
          .join("") +
        "</div>"
      );
    }
    function sidecarStatusLabel(tone) {
      if (tone === "ok") return "Healthy";
      if (tone === "warn") return "Degraded";
      if (tone === "error") return "Down";
      return "Not configured";
    }
    function renderSidecarSection(title, snap, opts) {
      opts = opts || {};
      if (!snap || !snap.configured) {
        return (
          "<div class='sys-section'><h2>" +
          esc(title) +
          "</h2><p class='sys-hint'>" +
          esc(snap && snap.hint ? snap.hint : opts.defaultHint || "Sidecar URL not set on this server.") +
          "</p></div>"
        );
      }
      var tone = snap.statusTone || "warn";
      var hst = snap.health || {};
      var api = snap.api || {};
      var healthLabel = hst.ok ? "OK" : hst.reached ? "HTTP error" : "Unreachable";
      var apiLine = "";
      if (api.skipReason === "no_secret_on_game_server") {
        apiLine =
          "<p class='sys-hint'>Set <code class='mono'>" +
          esc(opts.secretEnv || "API_SECRET") +
          "</code> on <strong>this</strong> server (same value as the sidecar) to verify <code class='mono'>" +
          esc(opts.apiPath || "/v1/…") +
          "</code>.</p>";
      } else if (api.attempted && api.ok) {
        apiLine =
          "<p class='sys-hint'><strong>Authenticated API</strong> - OK in " +
          esc(String(api.latencyMs)) +
          " ms" +
          (opts.apiOkSuffix ? " " + opts.apiOkSuffix : "") +
          ".</p>";
      } else if (api.attempted) {
        apiLine =
          "<p class='sys-hint err'><strong>Authenticated API</strong> - " +
          esc(String(api.error || "failed")) +
          "</p>";
      }
      var logsBlock = "";
      if (tone !== "ok" && snap.logsHint) {
        logsBlock =
          "<p class='sys-hint sys-logs-hint'><strong>Host logs</strong> - run on the VPS: <code class='mono'>" +
          esc(String(snap.logsHint)) +
          "</code></p>";
      }
      return (
        "<div class='sys-section'>" +
        "<div class='sys-status-head'>" +
        "<span class='sys-status-dot sys-status-dot--" +
        esc(tone) +
        "' aria-hidden='true'></span>" +
        "<h2>" +
        esc(title) +
        "</h2>" +
        "<span class='sys-status-label'>" +
        esc(sidecarStatusLabel(tone)) +
        "</span></div>" +
        "<p class='sys-hint'>Probed at <code class='mono'>" +
        esc(snap.baseUrl || "") +
        "</code> (read-only; no secrets returned).</p>" +
        "<div class='sys-grid'>" +
        "<div class='sys-card'><label>Health</label><div class='val'>" +
        esc(healthLabel) +
        "</div></div>" +
        "<div class='sys-card'><label>HTTP status</label><div class='val'>" +
        esc(String(hst.statusCode != null ? hst.statusCode : "-")) +
        "</div></div>" +
        "<div class='sys-card'><label>Latency</label><div class='val'>" +
        esc(String(hst.latencyMs != null ? hst.latencyMs : "-")) +
        " ms</div></div>" +
        "<div class='sys-card'><label>Service id</label><div class='val' style='font-size:0.78rem'>" +
        esc(String(hst.service || "-")) +
        "</div></div></div>" +
        (hst.error && !hst.ok
          ? "<p class='sys-hint err'><strong>Health detail</strong> - " +
            esc(String(hst.error)) +
            "</p>"
          : "") +
        apiLine +
        logsBlock +
        "</div>"
      );
    }
    async function runStatsReport(preview) {
      var status = document.getElementById("sys-stats-status");
      var out = document.getElementById("sys-stats-out");
      var sendBtn = document.getElementById("sys-stats-send");
      var prevBtn = document.getElementById("sys-stats-preview");
      var token = readAuthToken();
      if (!token) {
        if (status) status.textContent = "Not signed in.";
        return;
      }
      if (sendBtn) sendBtn.disabled = true;
      if (prevBtn) prevBtn.disabled = true;
      if (status) status.textContent = preview ? "Building preview…" : "Sending…";
      try {
        var url = "/api/admin/system/daily-stats/send" + (preview ? "?preview=1" : "");
        var r = await fetch(url, {
          method: "POST",
          headers: { authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (!r.ok) {
          if (status) status.textContent = "Failed (" + r.status + ").";
          return;
        }
        var j = await r.json();
        if (status) status.textContent = j.sent ? "Sent to Telegram." : "Preview built (not sent).";
        if (out) {
          out.style.display = "block";
          out.textContent = String(j.message || "");
        }
      } catch (e) {
        if (status) status.textContent = "Network error.";
      } finally {
        if (sendBtn) sendBtn.disabled = false;
        if (prevBtn) prevBtn.disabled = false;
      }
    }
    async function runHourlyDigest(preview) {
      var status = document.getElementById("sys-hourly-status");
      var out = document.getElementById("sys-hourly-out");
      var sendBtn = document.getElementById("sys-hourly-send");
      var prevBtn = document.getElementById("sys-hourly-preview");
      var token = readAuthToken();
      if (!token) {
        if (status) status.textContent = "Not signed in.";
        return;
      }
      if (sendBtn) sendBtn.disabled = true;
      if (prevBtn) prevBtn.disabled = true;
      if (status) status.textContent = preview ? "Building preview…" : "Sending…";
      try {
        var url = "/api/admin/system/hourly-activity/send" + (preview ? "?preview=1" : "");
        var r = await fetch(url, {
          method: "POST",
          headers: { authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (!r.ok) {
          if (status) status.textContent = "Failed (" + r.status + ").";
          return;
        }
        var j = await r.json();
        if (status) status.textContent = j.sent ? "Sent to Telegram." : "Preview built (not sent).";
        if (out) {
          out.style.display = "block";
          out.textContent = String(j.message || "");
        }
      } catch (e) {
        if (status) status.textContent = "Network error.";
      } finally {
        if (sendBtn) sendBtn.disabled = false;
        if (prevBtn) prevBtn.disabled = false;
      }
    }
    function wireStatsButtons() {
      var sendBtn = document.getElementById("sys-stats-send");
      if (sendBtn) sendBtn.addEventListener("click", function () { runStatsReport(false); });
      var prevBtn = document.getElementById("sys-stats-preview");
      if (prevBtn) prevBtn.addEventListener("click", function () { runStatsReport(true); });
      var hourlySend = document.getElementById("sys-hourly-send");
      if (hourlySend) hourlySend.addEventListener("click", function () { runHourlyDigest(false); });
      var hourlyPrev = document.getElementById("sys-hourly-preview");
      if (hourlyPrev) hourlyPrev.addEventListener("click", function () { runHourlyDigest(true); });
    }
    var pollTimer = null;
    function setPolling(on) {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (on) pollTimer = setInterval(load, 10000);
    }
    async function load() {
      var panel = document.getElementById("panel");
      if (!panel) return;
      var token = readAuthToken();
      if (!token) {
        setPolling(false);
        panel.innerHTML =
          "<p class='err'>Not signed in.</p><p class='sys-hint'>Open <a href='/admin'>Admin</a>, sign in with your wallet, then return here.</p>";
        return;
      }
      try {
        var r = await fetch("/api/admin/system/snapshot", {
          headers: { authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (r.status === 403) {
          setPolling(false);
          panel.innerHTML =
            "<p class='err'>Forbidden</p><p class='sys-hint'>This page is only available to server admin wallets (<code class='mono'>ADMIN_ADDRESSES</code> in server config).</p>";
          return;
        }
        if (!r.ok) {
          setPolling(false);
          panel.innerHTML = "<p class='err'>Failed to load (" + r.status + ").</p>";
          return;
        }
        var j = await r.json();
        setPolling(true);
        var piFeatureCount =
          j.paymentIntent && j.paymentIntent.configured && j.paymentIntent.api
            ? j.paymentIntent.api.featureKindCount
            : null;
        var piBlock = renderSidecarSection("Payment intent service", j.paymentIntent, {
          defaultHint:
            "Set PAYMENT_INTENT_SERVICE_URL on this server. With Docker Compose profile <code class='mono'>payment</code>, use <code class='mono'>http://payment-intent:3090</code>.",
          secretEnv: "PAYMENT_INTENT_API_SECRET",
          apiPath: "GET /v1/meta/features",
          apiOkSuffix:
            piFeatureCount != null ? "(" + String(piFeatureCount) + " feature kinds)" : "",
        });
        var payoutBlock = renderSidecarSection("Payout service", j.payoutService, {
          defaultHint:
            "Set PAYOUT_SERVICE_URL on this server (Compose default: <code class='mono'>http://payout:3091</code>).",
          secretEnv: "PAYOUT_SERVICE_API_SECRET",
          apiPath: "GET /v1/pending/totals",
        });
        var analyticsBlock = renderSidecarSection("Analytics service", j.analyticsService, {
          defaultHint:
            "Set ANALYTICS_SERVICE_URL on this server (Compose default: <code class='mono'>http://analytics:3092</code>).",
          secretEnv: "ANALYTICS_SERVICE_API_SECRET",
          apiPath: "GET /health",
        });
        var p = j.process || {};
        var uptimeStr = "-";
        if (j.uptimeSec != null && Number.isFinite(Number(j.uptimeSec))) {
          var sec = Math.floor(Number(j.uptimeSec));
          uptimeStr = Math.floor(sec / 60) + "m " + (sec % 60) + "s";
        }
        panel.innerHTML =
          piBlock +
          payoutBlock +
          analyticsBlock +
          "<div class='sys-actions'>" +
          "<button type='button' id='sys-refresh'>Refresh now</button>" +
          "<label><input type='checkbox' id='sys-poll' checked/> Auto-refresh every 10s</label></div>" +
          "<div class='sys-grid'>" +
          "<div class='sys-card'><label>Uptime</label><div class='val'>" +
          esc(uptimeStr) +
          "</div></div>" +
          "<div class='sys-card'><label>RSS</label><div class='val'>" +
          num(p.rssMiB, 1) +
          " MiB</div></div>" +
          "<div class='sys-card'><label>Heap used</label><div class='val'>" +
          num(p.heapUsedMiB, 1) +
          " MiB</div></div>" +
          "<div class='sys-card'><label>Node</label><div class='val' style='font-size:0.82rem'>" +
          esc(String(p.node || "-")) +
          "</div></div>" +
          "<div class='sys-card'><label>PID</label><div class='val'>" +
          esc(String(p.pid != null ? p.pid : "-")) +
          "</div></div>" +
          "</div>" +
          "<div class='sys-section'><h2>Event loop delay (max per " +
          esc(String((j.sampling && j.sampling.intervalMs) || 5000)) +
          " ms sample)</h2>" +
          "<p class='sys-hint'>Each bar shows the longest interval between 20 ms probes. Download the last ten minutes of samples with stall timings, open requests and world saves to investigate spikes. Record stalls to see which code ran during each one of 20 ms or more. Starting a recording pauses the server for a moment, usually under half a second.</p>" +
          barChartHtml(j.lagSeries, "maxMs", "") +
          worldSaveSummary(j.worldSaves) +
          recordingSummary(j.cpuRecording, j.stallProfiles) +
          "<div class='sys-actions'><button type='button' id='sys-lag-download'>Download event loop report</button>" +
          recordButton(j.cpuRecording, j.now) + "</div>" +
          "</div>" +
          "<div class='sys-section'><h2>Resident set (RSS), MiB</h2>" +
          "<p class='sys-hint'>Memory trend from the same sampling interval.</p>" +
          barChartHtml(j.memSeries, "rssMiB", "chart-cols--mem") +
          "</div>" +
          "<div class='sys-section'><h2>Hourly activity digest</h2>" +
          "<p class='sys-hint'>One Telegram message per UTC hour: most active players over the <strong>last 24 hours</strong> (played time, NIM earned, online room, sessions, chat) plus who joined this hour. Replaces per-connect notices. Requires <code class='mono'>TELEGRAM_BOT_TOKEN</code> / <code class='mono'>TELEGRAM_CHAT_ID</code> and the Analytics Service; otherwise use Preview.</p>" +
          "<div class='sys-actions'>" +
          "<button type='button' id='sys-hourly-send'>Send hourly digest to Telegram</button>" +
          "<button type='button' id='sys-hourly-preview'>Preview digest (no send)</button>" +
          "<span id='sys-hourly-status' class='sys-hint' style='margin:0'></span></div>" +
          "<pre id='sys-hourly-out' class='mono' style='white-space:pre-wrap;margin:0;display:none;background:#0a0f18;border:1px solid #263348;border-radius:6px;padding:0.5rem 0.6rem;color:#b8c5d9'></pre>" +
          "</div>" +
          "<div class='sys-section'><h2>End-of-day stats report</h2>" +
          "<p class='sys-hint'>Send the stats summary for the <strong>rolling last 24 hours</strong> to Telegram now (unique sign-ins, new users, Nimiq Pay vs other, NIM paid out, active in-game time). Requires <code class='mono'>TELEGRAM_BOT_TOKEN</code> / <code class='mono'>TELEGRAM_CHAT_ID</code>; otherwise use Preview.</p>" +
          "<div class='sys-actions'>" +
          "<button type='button' id='sys-stats-send'>Send last 24h to Telegram</button>" +
          "<button type='button' id='sys-stats-preview'>Preview (no send)</button>" +
          "<span id='sys-stats-status' class='sys-hint' style='margin:0'></span></div>" +
          "<pre id='sys-stats-out' class='mono' style='white-space:pre-wrap;margin:0;display:none;background:#0a0f18;border:1px solid #263348;border-radius:6px;padding:0.5rem 0.6rem;color:#b8c5d9'></pre>" +
          "</div>" +
          "<div class='sys-section'><h2>Diagnostic log (recent)</h2>" +
          "<p class='sys-hint'>Structured lines captured in-process (not full OS logs). Enable <code class='mono'>WS_METRICS_INTERVAL_MS=10000</code> on the server for WebSocket volume summaries.</p>" +
          renderLog(j.logs) +
          "</div>";
        wireStatsButtons();
        document.getElementById("sys-record").addEventListener("click", startRecording);
        document.getElementById("sys-lag-download").addEventListener("click", function () {
          // Export only performance telemetry. The rest of the snapshot includes private service data.
          var report = {
            capturedAt: new Date(j.now).toISOString(),
            node: p.node, uptimeSec: j.uptimeSec, sampling: j.sampling,
            lagSeries: j.lagSeries, memSeries: j.memSeries, worldSaves: j.worldSaves,
            cpuRecording: j.cpuRecording, stallProfiles: j.stallProfiles,
            events: j.logs.filter(function (line) {
              return line.msg.startsWith("[slow-work] ") || line.msg.startsWith("[event-loop] stall ");
            })
          };
          var link = document.createElement("a");
          link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
          link.download = "nspace-event-loop-" + j.now + ".json";
          link.click();
          setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
        });
        var btn = document.getElementById("sys-refresh");
        if (btn) btn.addEventListener("click", load);
        var pollCb = document.getElementById("sys-poll");
        if (pollCb) {
          pollCb.addEventListener("change", function () {
            setPolling(pollCb.checked);
          });
        }
      } catch (e) {
        setPolling(false);
        panel.innerHTML = "<p class='err'>Network error</p>";
      }
    }
    load();
  </script>
</body>
</html>`;
}
