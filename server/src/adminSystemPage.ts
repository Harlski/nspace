import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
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
    ${adminUiCss()}
    .sys-svc { display: flex; align-items: center; gap: 0.6rem; }
    .sys-svc small, .sys-todo { display: block; font-size: 0.76rem; font-weight: 400; color: #8b9cb3; }
    .sys-svc small:empty { display: none; }
    .sys-strip { display: inline-grid; grid-template-columns: repeat(24, 1fr); gap: 2px; width: 9rem; height: 1.3rem; vertical-align: middle; }
    .sys-strip i { border-radius: 2px; background: #263348; }
    .sys-strip .is-ok { background: #34d399; }
    .sys-strip .is-warn { background: #fbbf24; }
    .sys-strip .is-error { background: #f87171; }
    .sys-badge { flex: none; text-transform: none; }
    .adm-label .sys-todo { color: #b8c5d9; }
    .adm-label .sys-todo--bad { color: #fcd34d; }
    @media (max-width: 640px) { .sys-strip { width: 4.5rem; gap: 1px; } }
    .sys-dot { flex: none; width: 0.65rem; height: 0.65rem; border-radius: 50%; background: #4b5563; }
    .sys-dot--ok { background: #34d399; }
    .sys-dot--warn { background: #fbbf24; }
    .sys-dot--error { background: #f87171; }
    .sys-note { margin: 0 0 1rem; padding: 0.6rem 0.9rem; border-left: 3px solid #f87171; border-radius: 6px; background: #1d1720; font-size: 0.8rem; font-weight: 400; color: #e3c9cd; overflow-wrap: anywhere; }
    .sys-note code { user-select: all; }
    .sys-hint { margin: 0.5rem 0 0; font-size: 0.78rem; font-weight: 400; color: #8b9cb3; line-height: 1.45; overflow-wrap: anywhere; }
    .sys-log { max-height: 22rem; overflow: auto; padding: 0 0.9rem 0.7rem; }
    .sys-log div { padding: 0.25rem 0; border-top: 1px solid #1e293a; font-size: 0.76rem; font-weight: 400; line-height: 1.45; color: #b8c5d9; overflow-wrap: anywhere; }
    .sys-log time { margin-right: 0.45rem; color: #8b9cb3; font-variant-numeric: tabular-nums; }
    .sys-log .is-warn { color: #fcd34d; }
    .sys-log .is-error { color: #f87171; }
    .sys-out { margin: 0; padding: 0.7rem 0.9rem; border-top: 1px solid #1e293a; font: inherit; font-size: 0.8rem; font-weight: 400; white-space: pre-wrap; overflow-wrap: anywhere; color: #b8c5d9; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("system")}
  <div class="adm-bar" style="justify-content:space-between">
    <h1 class="ms-doc-title" style="margin:0">System</h1>
    <label class="adm-bar adm-hint" id="sys-auto" style="margin:0" hidden>Refresh every 10 s <input type="checkbox" role="switch" class="adm-switch" id="sys-poll" checked/></label>
  </div>
  <div id="panel"></div>
  <div id="sys-more" hidden>
    <section class="adm-card">
      <h2>Telegram reports</h2>
      <div class="adm-row">
        <div class="adm-label">Hourly activity<small>Most active players over 24 hours, and who joined this hour</small></div>
        <div><button type="button" class="adm-btn adm-btn--quiet" data-report="hourly-activity" data-preview="1">Preview</button>
        <button type="button" class="adm-btn" data-report="hourly-activity">Send</button></div>
      </div>
      <div class="adm-row">
        <div class="adm-label">Last 24 hours<small>Sign-ins, new players, NIM paid out, time played</small></div>
        <div><button type="button" class="adm-btn adm-btn--quiet" data-report="daily-stats" data-preview="1">Preview</button>
        <button type="button" class="adm-btn" data-report="daily-stats">Send</button></div>
      </div>
      <pre class="sys-out" id="sys-out" hidden></pre>
    </section>
    <section class="adm-card"><h2>Recent log</h2><div class="sys-log" id="sys-log"></div></section>
  </div>
  <script>
    ${adminUiClientJs()}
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
      return "<button type='button' class='adm-btn adm-btn--quiet' id='sys-record'" + (left ? " disabled" : "") + ">" +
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
    function chart(points, key, unit, cls) {
      if (!points || !points.length) return "<p class='adm-empty'>First sample in a few seconds</p>";
      return admBars(points.map(function (p) { return Number(p[key]) || 0; }),
        points.map(function (p) { return utcTime(p.t) + " · " + num(p[key], 1) + unit; }), cls);
    }
    function stat(value, label) {
      return "<div class='adm-stat'><b>" + esc(value) + "</b><span>" + esc(label) + "</span></div>";
    }
    function uptime(sec) {
      sec = Math.floor(Number(sec));
      if (!Number.isFinite(sec)) return "-";
      var d = Math.floor(sec / 86400), h = Math.floor(sec / 3600) % 24, m = Math.floor(sec / 60) % 60;
      return d ? d + "d " + h + "h" : h ? h + "h " + m + "m" : m + "m " + (sec % 60) + "s";
    }
    var STATES = { up: ["ok", "Up"], down: ["error", "Down"], off: ["off", "Not set up"] };
    function percent(v) {
      // Never rounds a real outage up to 100.
      return v == null ? "-" : v === 100 ? "100%" : num(Math.floor(v * 100) / 100, v < 99 ? 1 : 2) + "%";
    }
    function minutes(ms) {
      return uptime(Math.max(60, Math.round(ms / 60000) * 60)).replace(" 0s", "");
    }
    /** One bar per hour of the last day. */
    function dayStrip(hours) {
      return "<span class='sys-strip' role='img' aria-label='Last 24 hours'>" + hours.map(function (h) {
        var all = h.up + h.down;
        return "<i class='" + (!all ? "" : !h.down ? "is-ok" : h.up ? "is-warn" : "is-error") + "' title='" + esc(new Date(h.t).toISOString().slice(11, 16) + " UTC · " +
          (!all ? "not checked" : h.down ? h.down + " min down" : "up")) + "'></i>";
      }).join("") + "</span>";
    }
    function serviceDetail(s) {
      if (s.state === "off") return "";
      if (s.state === "down") return s.error + (s.downSince ? " since " + new Date(s.downSince).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "");
      if (s.otherVersion) return "Runs another release than the game server";
      return s.lastDown ? "Last down " + new Date(s.lastDown.from).toISOString().slice(0, 16).replace("T", " ") + " UTC, " + minutes(s.lastDown.to - s.lastDown.from) : "";
    }
    function servicesCard(rows) {
      return "<section class='adm-card'><h2>Services</h2><div class='adm-scroll'><table class='adm-table sys-table'><thead><tr><th>Service</th><th>Running for</th><th class='adm-hide-sm'>Release</th><th class='adm-hide-sm'>Response</th><th>Last 24 h</th><th></th><th class='adm-hide-sm'>7 days</th></tr></thead><tbody>" +
        (rows || []).map(function (s) {
          var st = STATES[s.state] || STATES.off, detail = serviceDetail(s);
          var tone = s.state === "up" && s.otherVersion ? "warn" : st[0];
          return "<tr><td><span class='sys-svc'><i class='sys-dot sys-dot--" + tone + "' title='" + st[1] + "'></i><span><b>" + esc(s.name) + "</b>" +
            "<small>" + esc(s.state === "up" ? detail : st[1] + (detail ? ": " + detail : "")) + "</small></span></span></td>" +
            "<td class='adm-nowrap'>" + (s.uptimeSec == null ? "-" : uptime(s.uptimeSec)) + "</td>" +
            "<td class='adm-dim adm-hide-sm'>" + esc(s.version || "-") + "</td>" +
            "<td class='adm-dim adm-nowrap adm-hide-sm'>" + (s.latencyMs == null ? "-" : esc(s.latencyMs) + " ms") + "</td>" +
            "<td>" + dayStrip(s.hours) + "</td><td class='adm-nowrap'>" + percent(s.day) + "</td><td class='adm-dim adm-nowrap adm-hide-sm'>" + percent(s.week) + "</td></tr>";
        }).join("") + "</tbody></table></div></section>";
    }
    var SETUP_TONES = { on: "adm-badge--green", test: "adm-badge--blue", off: "" };
    /** Each feature with its switch, and what has to be set before it works. */
    function setupCard(rows) {
      return "<section class='adm-card'><h2>Setup</h2>" + (rows || []).map(function (r) {
        var name = r.href ? "<a href='" + esc(r.href) + "'>" + esc(r.name) + "</a>" : esc(r.name);
        // A feature that is on but not ready is a problem now; one that is off only a to-do.
        var bad = r.todo.length && r.state !== "off";
        return "<div class='adm-row'><div class='adm-label'>" + name +
          r.todo.map(function (t) { return "<small class='sys-todo" + (bad ? " sys-todo--bad" : "") + "'>" + esc(t) + "</small>"; }).join("") +
          (r.todo.length ? "" : "<small>" + (r.state === "off" ? "Ready to switch on" : "Everything is set") + "</small>") +
          "</div><span class='adm-badge sys-badge " + (SETUP_TONES[r.state] || "") + "'>" + esc(r.label) + "</span></div>";
      }).join("") + "</section>";
    }
    var PROBES = [
      ["paymentIntent", "Payments", "PAYMENT_INTENT_API_SECRET"],
      ["payoutService", "Payouts", "PAYOUT_SERVICE_API_SECRET"],
      ["analyticsService", "Analytics", "ANALYTICS_SERVICE_API_SECRET"]
    ];
    /** Details only for a service that needs attention. */
    function serviceNote(s, snap) {
      if (!snap || !snap.configured) return "";
      var health = snap.health || {}, api = snap.api || {}, notes = [];
      if (!health.ok) notes.push(esc(health.error || (health.reached ? "HTTP " + health.statusCode : "Unreachable")));
      if (api.skipReason === "no_secret_on_game_server") notes.push("Set <code>" + s[2] + "</code> on this server to check its API");
      else if (api.attempted && !api.ok) notes.push("API: " + esc(api.error || "failed"));
      if (snap.statusTone !== "ok" && snap.logsHint) notes.push("Logs on the VPS: <code>" + esc(snap.logsHint) + "</code>");
      return notes.length ? "<p class='sys-note'><b>" + s[1] + "</b> · " + notes.join(" · ") + "</p>" : "";
    }
    function damagedFilesNote(files) {
      if (!files || !files.length) return "";
      return "<p class='sys-note'><b>Damaged data files</b> · The server could not read these files and may have started without their data. Restore them, then delete the copies:<br/><code>" +
        files.map(esc).join("</code><br/><code>") + "</code></p>";
    }
    function downloadReport(j) {
      // Export only performance telemetry. The rest of the snapshot includes private service data.
      var report = {
        capturedAt: new Date(j.now).toISOString(),
        node: j.process && j.process.node, uptimeSec: j.uptimeSec, sampling: j.sampling,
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
    }
    var logKey = "";
    function renderLog(logs) {
      var el = document.getElementById("sys-log");
      var last = logs && logs.length ? logs[logs.length - 1] : null;
      var key = last ? logs.length + ":" + last.t + ":" + last.msg : "none";
      if (!el || key === logKey) return;
      logKey = key;
      el.innerHTML = last ? logs.slice().reverse().map(function (row) {
        return "<div class='is-" + esc(row.level || "info") + "'><time>" + esc(utcTime(row.t)) + "</time>" + esc(row.msg || "") + "</div>";
      }).join("") : "<p class='adm-empty'>Nothing logged yet</p>";
    }
    var pollTimer = null;
    function stop(html) {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
      var more = document.getElementById("sys-more"), auto = document.getElementById("sys-auto");
      if (more) more.hidden = true;
      if (auto) auto.hidden = true;
      document.getElementById("panel").innerHTML = html;
    }
    async function load() {
      if (!readAuthToken()) { stop(admGate(0)); return; }
      var out = await admApi("/api/admin/system/snapshot");
      if (!out.ok) {
        // A restart or a lost connection: keep the page and try again on the next refresh.
        if (pollTimer && (!out.status || out.status >= 500)) { admToast(admError(out), true); return; }
        stop(admGate(out.status || "network error"));
        return;
      }
      var j = out.body, p = j.process || {};
      document.getElementById("panel").innerHTML =
        damagedFilesNote(j.damagedFiles) +
        PROBES.map(function (s) { return serviceNote(s, j[s[0]]); }).join("") +
        servicesCard(j.services) + setupCard(j.setup) +
        "<div class='adm-stats'>" + stat(num(p.rssMiB, 0) + " MiB", "Memory") +
        stat(num(p.heapUsedMiB, 0) + " MiB", "Heap") + stat(p.node || "-", "Node") + stat(p.pid != null ? p.pid : "-", "Process") + "</div>" +
        "<div class='adm-cols'><section class='adm-card'><h2>Longest pause, ms</h2><div class='adm-body'>" + chart(j.lagSeries, "maxMs", " ms") +
        worldSaveSummary(j.worldSaves) + recordingSummary(j.cpuRecording, j.stallProfiles) + "</div></section>" +
        "<section class='adm-card'><h2>Memory, MiB</h2><div class='adm-body'>" + chart(j.memSeries, "rssMiB", " MiB", "adm-chart--violet") + "</div></section></div>" +
        "<div class='adm-bar'>" + recordButton(j.cpuRecording, j.now) +
        "<button type='button' class='adm-btn adm-btn--quiet' id='sys-lag-download'>Download report</button>" +
        "<p class='adm-hint'>Recording finds the code behind pauses of 20 ms or more. Starting it stops the game for up to half a second.</p></div>";
      document.getElementById("sys-record").addEventListener("click", startRecording);
      document.getElementById("sys-lag-download").addEventListener("click", function () { downloadReport(j); });
      renderLog(j.logs);
      var more = document.getElementById("sys-more"), auto = document.getElementById("sys-auto");
      if (more) more.hidden = false;
      if (auto) auto.hidden = false;
      if (!pollTimer) {
        pollTimer = setInterval(function () {
          if (!document.hidden && document.getElementById("sys-poll").checked) void load();
        }, 10000);
      }
    }
    async function sendReport(btn) {
      var preview = Boolean(btn.dataset.preview);
      btn.disabled = true;
      var res = await admApi("/api/admin/system/" + btn.dataset.report + "/send" + (preview ? "?preview=1" : ""), "POST");
      btn.disabled = false;
      if (!res.ok) { admToast(admError(res), true); return; }
      if (!preview) admToast(res.body.sent ? "Sent" : "Not sent", !res.body.sent);
      var box = document.getElementById("sys-out");
      box.textContent = String(res.body.message || "");
      box.hidden = false;
    }
    if (document.querySelectorAll) document.querySelectorAll("[data-report]").forEach(function (b) {
      b.addEventListener("click", function () { void sendReport(b); });
    });
    load();
  </script>
</body>
</html>`;
}
