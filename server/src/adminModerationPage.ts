import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import {
  adminPlayerLinkClientJs,
  adminPlayerLinkCss,
} from "./adminPlayerLinkSnippet.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/moderation` (sanction lists; player dossier is `/admin/user/:profile`). */
export function adminModerationPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Moderation - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
    ${adminPlayerLinkCss()}
    .mod-note { overflow-wrap: anywhere; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("moderation")}
  <h1 class="ms-doc-title">Moderation</h1>
  <div id="gate"></div>
  <div id="app" hidden>
    <form class="adm-bar" id="search">
      <input class="adm-input adm-input--grow" id="q" type="search" placeholder="Username or wallet" aria-label="Username or wallet" autocomplete="off"/>
      <button class="adm-btn">Open player</button>
    </form>
    <section class="adm-card">
      <div class="adm-head"><div class="adm-seg" id="tabs"></div></div>
      <div id="list"></div>
    </section>
    <section class="adm-card">
      <h2>Mining Challenge</h2>
      <div class="adm-body">
        <div class="adm-bar">
          <input class="adm-input adm-input--grow" id="target" type="search" placeholder="Username or wallet" aria-label="Player for the Mining Challenge" autocomplete="off"/>
          <button type="button" class="adm-btn" data-challenge="open">Challenge</button>
          <button type="button" class="adm-btn adm-btn--quiet" data-challenge="grant">Grant</button>
          <button type="button" class="adm-btn adm-btn--quiet" data-challenge="revoke">Revoke</button>
        </div>
        <p class="adm-hint"><b>Challenge</b> stops the player mining for 15 minutes unless they pass the captcha. <b>Grant</b> lets a player challenge others.</p>
      </div>
    </section>
  </div>
  <script>
(function () {
  ${adminUiClientJs()}
  ${adminPlayerLinkClientJs()}
  var PER_PAGE = 20;
  var TABS = [
    ["miningRestrictions", "Mining"],
    ["channelMutes", "Muted"],
    ["usernameBans", "Username bans"],
    ["challengeGrants", "Challenge grants"]
  ];
  var data = {};
  var tab = TABS[0][0];
  var page = 0;
  function $(id) { return document.getElementById(id); }

  function rowsFor(key) {
    var q = $("q").value.trim().toLowerCase();
    var compact = q.replace(/\\s+/g, "");
    return (data[key] || []).filter(function (r) {
      return !q || adminNormWallet(r.address || r.wallet).toLowerCase().indexOf(compact) >= 0 ||
        String(r.displayName || "").toLowerCase().indexOf(q) >= 0;
    });
  }
  function rowHtml(r) {
    var wallet = r.address || r.wallet;
    return "<tr data-href='" + esc(r.profilePath || adminProfileHref(wallet, r.username)) + "'><td>" +
      adminPlayerLinkHtml({ wallet: wallet, username: r.username, displayName: r.displayName }) + "</td>" +
      (tab === "miningRestrictions" ? "<td class='adm-dim mod-note'>" + esc(r.note || "") + "</td>" : "") +
      (tab === "challengeGrants" ? "" : "<td class='adm-dim adm-hide-sm'>" + esc(r.byName || "-") + "</td>") +
      "<td class='adm-dim adm-nowrap'>" + admDate(r.at || r.grantedAt) + "</td></tr>";
  }
  function render() {
    $("tabs").innerHTML = TABS.map(function (t) {
      return "<button type='button' data-tab='" + t[0] + "' aria-pressed='" + (t[0] === tab) + "'>" + t[1] + "<b>" + rowsFor(t[0]).length + "</b></button>";
    }).join("");
    var rows = rowsFor(tab);
    var pages = Math.ceil(rows.length / PER_PAGE);
    page = Math.max(0, Math.min(page, pages - 1));
    $("list").innerHTML = rows.length
      ? "<table class='adm-table'><thead><tr><th>Player</th>" + (tab === "miningRestrictions" ? "<th>Note</th>" : "") +
        (tab === "challengeGrants" ? "" : "<th class='adm-hide-sm'>By</th>") + "<th>Since</th></tr></thead><tbody>" +
        rows.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map(rowHtml).join("") + "</tbody></table>" + admPager(page, pages)
      : "<p class='adm-empty'>" + ($("q").value.trim() ? "No matches" : "Nobody here") + "</p>";
  }

  async function openPlayer(q) {
    if (!q) return;
    var out = await admApi("/api/admin/player?q=" + encodeURIComponent(q));
    if (out.ok && out.body.player) {
      location.href = out.body.player.profilePath || adminProfileHref(out.body.player.wallet, out.body.player.username);
    } else {
      admToast(out.status === 404 ? "No player found" : out.status === 400 ? "Enter a username or full wallet" : admError(out), true);
    }
  }
  async function load() {
    if (!readAuthToken()) { $("gate").innerHTML = admGate(0); return; }
    var out = await admApi("/api/admin/moderation");
    if (!out.ok) { $("app").hidden = true; $("gate").innerHTML = admGate(out.status || "network error"); return; }
    data = out.body;
    $("app").hidden = false;
    render();
  }

  $("q").addEventListener("input", function () { page = 0; render(); });
  $("search").addEventListener("submit", function (e) { e.preventDefault(); void openPlayer($("q").value.trim()); });
  $("tabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]");
    if (b) { tab = b.dataset.tab; page = 0; render(); }
  });
  $("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-page]");
    var tr = e.target.closest("tr[data-href]");
    if (b) { page = Number(b.dataset.page); render(); }
    else if (tr) location.href = tr.dataset.href;
  });
  document.querySelectorAll("[data-challenge]").forEach(function (b) {
    b.addEventListener("click", async function () {
      var target = $("target").value.trim();
      if (!target) { admToast("Enter a player", true); return; }
      var kind = b.dataset.challenge;
      b.disabled = true;
      var out = await admApi("/api/admin/moderation", "POST", kind === "open"
        ? { action: "mining_challenge", target: target }
        : { action: "challenge_grant", target: target, granted: kind === "grant" });
      b.disabled = false;
      if (!out.ok) { admToast(admError(out), true); return; }
      admToast(kind === "open" ? "Challenge sent" : kind === "grant" ? "Granted" : "Revoked");
      void load();
    });
  });

  // Older notices link here with ?wallet= or ?q=: send those on to the player's page.
  var params = new URLSearchParams(location.search);
  var asked = (params.get("wallet") || params.get("q") || "").trim();
  if (asked && readAuthToken()) { $("q").value = asked; void openPlayer(asked); }
  void load();
})();
  </script>
</body>
</html>`;
}
