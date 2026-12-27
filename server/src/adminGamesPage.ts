import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/games` - switch each community game off, on in one test room, or on for everyone. */
export function adminGamesPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Games - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
    .gam-row { flex-wrap: wrap; gap: 0.6rem; }
    .gam-row .adm-label { flex: 1 1 14rem; }
    .gam-room { display: flex; gap: 0.4rem; }
    .gam-room .adm-input { width: 11rem; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("games")}
  <h1 class="ms-doc-title">Games</h1>
  <div id="gate"></div>
  <section id="page" class="adm-card" hidden></section>
  <script>
(function () {
  ${adminUiClientJs()}
  var STATES = [["off", "Off"], ["room", "Test room"], ["all", "Everyone"]];
  var games = [];
  /** Game whose test room is being typed, before anything is saved. */
  var editing = "";
  var page = document.getElementById("page");
  function draw() {
    page.innerHTML = games.length ? games.map(function (g) {
      var shown = editing === g.id ? "room" : g.state;
      return "<div class='adm-row gam-row' data-id='" + esc(g.id) + "'><div class='adm-label'>" + esc(g.icon + " " + g.title) +
        "<small>" + esc(g.id + " " + g.version) + " · " + g.running + " running · since restart: " + g.started + " started, " + g.finished + " finished, " + g.refused + " calls refused</small></div>" +
        (shown === "room" ? "<form class='gam-room'><input class='adm-input' name='room' aria-label='Test room id' placeholder='Room id' required maxlength='64' value='" + esc(g.roomId) + "'/><button class='adm-btn'>Save</button></form>" : "") +
        "<div class='adm-seg' role='group' aria-label='" + esc(g.title) + "'>" + STATES.map(function (s) {
          return "<button type='button' data-state='" + s[0] + "' aria-pressed='" + (s[0] === shown) + "'>" + s[1] + "</button>";
        }).join("") + "</div></div>";
    }).join("") + "<p class='adm-body adm-hint'>Off ends every running game of that kind at once.</p>" : "<p class='adm-empty'>No games installed, or COMMUNITY_GAMES_ENABLED is off</p>";
  }
  async function save(id, body) {
    var out = await admApi("/api/admin/games/" + encodeURIComponent(id), "PUT", body);
    if (out.ok) { editing = ""; games = out.body.games; draw(); admToast("Saved"); return; }
    if (out.body && out.body.error === "off_until_restart") { admToast("Off, but it could not be saved. It may be back after a restart.", true); return load(); }
    admToast(admError(out), true);
  }
  page.addEventListener("click", function (e) {
    var b = e.target.closest("[data-state]");
    if (!b) return;
    var id = b.closest("[data-id]").dataset.id;
    if (b.dataset.state !== "room") return void save(id, { state: b.dataset.state });
    editing = id;
    draw();
    page.querySelector("[data-id='" + id + "'] input").focus();
  });
  page.addEventListener("submit", function (e) {
    e.preventDefault();
    void save(e.target.closest("[data-id]").dataset.id, { state: "room", roomId: e.target.room.value });
  });
  async function load() {
    var out = await admApi("/api/admin/games");
    if (!out.ok) { page.hidden = true; document.getElementById("gate").innerHTML = admGate(out.status || "network error"); return; }
    games = out.body.games;
    draw();
    page.hidden = false;
  }
  if (readAuthToken()) void load(); else document.getElementById("gate").innerHTML = admGate(0);
})();
  </script>
</body>
</html>`;
}
