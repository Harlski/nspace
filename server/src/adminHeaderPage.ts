import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import {
  HEADER_MARQUEE_MAX_MESSAGES,
  HEADER_MARQUEE_NEWS_MAX_LEN,
} from "./headerMarqueeSettingsStore.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/header` - in-game header marquee (login streaks + optional news). */
export function adminHeaderPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Header banner - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("header")}
  <h1 class="ms-doc-title">Header banner</h1>
  <div id="gate"></div>
  <form id="app" hidden>
    <div class="adm-cols">
      <section class="adm-card">
        <h2>Show</h2>
        <label class="adm-row"><span class="adm-label">Header banner<small>The strip under the in-game top bar</small></span><input type="checkbox" role="switch" class="adm-switch" id="banner"/></label>
        <label class="adm-row"><span class="adm-label">Login streaks<small>Top 10 leaderboard</small></span><input type="checkbox" role="switch" class="adm-switch" id="streak"/></label>
        <label class="adm-row"><span class="adm-label">Announcements<small>Take turns with the streaks</small></span><input type="checkbox" role="switch" class="adm-switch" id="news"/></label>
        <label class="adm-row"><span class="adm-label">Seconds per announcement</span><input type="number" class="adm-input" id="msgSec" min="1" max="120"/></label>
        <label class="adm-row"><span class="adm-label">Longest streak turn, seconds<small>Normally ends after one full scroll</small></span><input type="number" class="adm-input" id="streakSec" min="30" max="180"/></label>
      </section>
      <section class="adm-card">
        <h2>Announcements</h2>
        <div class="adm-body">
          <textarea class="adm-text" id="lines" rows="11" spellcheck="true" aria-label="Announcements, one per line"></textarea>
          <p class="adm-hint">One per line, up to ${HEADER_MARQUEE_MAX_MESSAGES} lines of ${HEADER_MARQUEE_NEWS_MAX_LEN} characters</p>
        </div>
      </section>
    </div>
    <button class="adm-btn" id="save">Save</button>
  </form>
  <script>
(function () {
  ${adminUiClientJs()}
  var URL_ = "/api/admin/header-marquee";
  function $(id) { return document.getElementById(id); }
  function show(j) {
    $("banner").checked = Boolean(j.bannerEnabled);
    $("streak").checked = Boolean(j.loginStreakLeaderboardEnabled);
    $("news").checked = Boolean(j.newsMessageEnabled);
    $("streakSec").value = j.marqueeStreakSeconds || 60;
    $("msgSec").value = j.marqueeMessageSeconds || 10;
    $("lines").value = (Array.isArray(j.newsMessages) ? j.newsMessages : []).join("\\n");
  }
  $("app").addEventListener("submit", async function (e) {
    e.preventDefault();
    var lines = $("lines").value.split(/\\r?\\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (lines.length > ${HEADER_MARQUEE_MAX_MESSAGES}) { admToast("At most ${HEADER_MARQUEE_MAX_MESSAGES} lines", true); return; }
    $("save").disabled = true;
    var out = await admApi(URL_, "PUT", {
      bannerEnabled: $("banner").checked,
      loginStreakLeaderboardEnabled: $("streak").checked,
      newsMessageEnabled: $("news").checked,
      newsMessages: lines,
      marqueeStreakSeconds: parseInt($("streakSec").value, 10),
      marqueeMessageSeconds: parseInt($("msgSec").value, 10)
    });
    $("save").disabled = false;
    admToast(out.ok ? "Saved" : admError(out), !out.ok);
  });
  void (async function () {
    if (!readAuthToken()) { $("gate").innerHTML = admGate(0); return; }
    var out = await admApi(URL_);
    if (!out.ok) { $("gate").innerHTML = admGate(out.status || "network error"); return; }
    show(out.body);
    $("app").hidden = false;
  })();
})();
  </script>
</body>
</html>`;
}
