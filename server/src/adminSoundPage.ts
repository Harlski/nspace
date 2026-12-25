import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import { adminPlayerLinkClientJs, adminPlayerLinkCss } from "./adminPlayerLinkSnippet.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/sound` - what players think of each sound, the brief for an AI, and who to credit. An open sound is in the URL hash. */
export function adminSoundPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Sound - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
    ${adminPlayerLinkCss()}
    .snd-name a { color: #e6edf7; text-decoration: none; }
    .snd-name small { display: block; font-size: 0.74rem; font-weight: 400; color: #8b9cb3; }
    .snd-mix { display: flex; gap: 2px; width: 7rem; height: 0.55rem; }
    .snd-mix i { display: block; min-width: 3px; border-radius: 2px; }
    .snd-love { background: #34a373; } .snd-fine { background: #64748b; } .snd-change { background: #d9912b; }
    .snd-key { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; padding: 0 0.9rem 0.6rem; font-size: 0.76rem; font-weight: 400; color: #9fb0c7; }
    .snd-key i { display: inline-block; width: 0.6rem; height: 0.6rem; margin-right: 0.3rem; border-radius: 2px; }
    .snd-back { display: inline-block; margin: 0 0 0.75rem; font-size: 0.84rem; color: var(--ms-link); text-decoration: none; }
    .snd-entry { padding: 0.65rem 0.9rem; border-top: 1px solid #1e293a; font-size: 0.86rem; }
    .snd-entry.is-skipped { opacity: 0.55; }
    .snd-entry__top, .snd-entry__foot { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.6rem; }
    .snd-entry__top small, .snd-entry__foot small { font-size: 0.74rem; font-weight: 400; color: #8b9cb3; }
    .snd-entry__top > small:last-child { margin-left: auto; }
    .snd-entry p { margin: 0.4rem 0; font-weight: 400; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; color: #d8e2f0; }
    .snd-entry__foot .adm-seg { margin-left: auto; }
    .ms-site .snd-entry .ident { width: 22px; height: 22px; }
    #brief { min-height: 19rem; font-family: ui-monospace, monospace; font-size: 0.74rem; line-height: 1.5; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("sound")}
  <h1 class="ms-doc-title">Sound</h1>
  <div id="gate"></div>
  <div id="page" class="adm-cols adm-cols--side" hidden>
    <div id="main"></div>
    <div>
      <section class="adm-card">
        <div class="adm-head"><h2 id="briefTitle">For AI</h2><button type="button" class="adm-btn" id="copyBrief">Copy</button></div>
        <div class="adm-body">
          <textarea class="adm-text" id="brief" readonly aria-labelledby="briefTitle"></textarea>
          <p class="adm-hint" style="margin-top:0.4rem">Players are P1, P2 and so on here. Names and wallets are left out.</p>
        </div>
      </section>
      <section class="adm-card" id="credits"></section>
    </div>
  </div>
  <script>
(function () {
  ${adminUiClientJs()}
  ${adminPlayerLinkClientJs()}
  var REVIEW = [["new", "New"], ["used", "Used"], ["skipped", "Skip"]];
  var RATING = { love: ["Love it", "green"], fine: ["It is fine", ""], change: ["Change it", "amber"] };
  /** Only the latest request may draw. */
  var turn = 0;
  var contributors = [];
  function $(id) { return document.getElementById(id); }
  function gate(code) { $("page").hidden = true; $("gate").innerHTML = admGate(code); }
  function link(p) { return adminPlayerLinkHtml({ wallet: p.wallet, username: p.username, displayName: p.displayName }); }
  function mix(r) {
    var parts = ["love", "fine", "change"].filter(function (k) { return r[k]; });
    var text = ["love", "fine", "change"].map(function (k) { return RATING[k][0] + ": " + r[k]; }).join(", ");
    return "<div class='snd-mix' role='img' title='" + text + "' aria-label='" + text + "'>" +
      parts.map(function (k) { return "<i class='snd-" + k + "' style='flex:" + r[k] + "'></i>"; }).join("") + "</div>";
  }
  function reasons(s, labels) {
    return s.reasons.slice(0, 3).map(function (r) { return esc(labels[r.reason]) + " " + r.count; }).join(" · ");
  }
  function setBrief(title, text) { $("briefTitle").textContent = title; $("brief").value = text; $("brief").scrollTop = 0; }
  function copy(text, done) {
    navigator.clipboard.writeText(text).then(function () { admToast(done); }, function () { admToast("Could not copy. Select the text instead.", true); });
  }

  function creditsHtml() {
    return "<div class='adm-head'><h2>Contributors · " + contributors.length + "</h2>" +
      (contributors.length ? "<button type='button' class='adm-btn adm-btn--quiet' id='copyCredits'>Copy names</button>" : "") + "</div>" +
      (contributors.length
        ? "<table class='adm-table'><thead><tr><th></th><th>Player</th><th>Sounds</th><th>Used</th></tr></thead><tbody>" +
          contributors.map(function (c) {
            return "<tr><td class='adm-dim'>P" + c.number + "</td><td>" + admIdentImg(c.wallet) + link(c) + "</td><td class='adm-dim'>" + c.sounds + "</td><td class='adm-dim'>" + (c.used || "") + "</td></tr>";
          }).join("") + "</tbody></table>"
        : "<p class='adm-empty'>No one yet</p>");
  }
  function creditsText() {
    function names(list) { return list.map(function (c) { return "- " + c.displayName + " (P" + c.number + ")"; }).join("\\n"); }
    var used = contributors.filter(function (c) { return c.used; });
    var others = contributors.filter(function (c) { return !c.used; });
    return (used.length ? "Shaped the sound:\\n" + names(used) + "\\n\\n" : "") + (others.length ? "Gave feedback:\\n" + names(others) + "\\n" : "");
  }
  async function loadAll(mine) {
    var out = await admApi("/api/admin/sound");
    if (mine !== turn) return null;
    if (!out.ok) { gate(out.status || "network error"); return null; }
    contributors = out.body.contributors;
    $("credits").innerHTML = creditsHtml();
    admLoadIdenticons($("credits"));
    return out.body;
  }

  function overviewHtml(data) {
    function table(title, kind) {
      var list = data.sounds.filter(function (s) { return s.kind === kind; }).sort(function (a, b) { return b.players - a.players; });
      return "<section class='adm-card'><h2>" + title + "</h2>" +
        "<table class='adm-table'><thead><tr><th>Sound</th><th>Players</th><th class='adm-hide-sm'>Ratings</th><th class='adm-hide-sm'>Top reasons</th></tr></thead><tbody>" +
        list.map(function (s) {
          return "<tr data-href='#" + s.id + "'><td class='snd-name'><a href='#" + s.id + "'>" + esc(s.name) + "</a><small>" + esc(s.when) + "</small></td>" +
            "<td class='adm-dim'>" + s.players + "</td><td class='adm-hide-sm'>" + (s.players ? mix(s.ratings) : "") + "</td><td class='adm-dim adm-hide-sm'>" + reasons(s, data.reasonLabels) + "</td></tr>";
        }).join("") + "</tbody></table></section>";
    }
    var idea = data.sounds.find(function (s) { return s.kind === "general"; });
    return "<div class='snd-key'><span><i class='snd-love'></i>Love it</span><span><i class='snd-fine'></i>It is fine</span><span><i class='snd-change'></i>Change it</span></div>" +
      table("Music", "music") + table("Effects", "effect") +
      "<section class='adm-card'><h2>Ideas</h2><div class='adm-row'><div class='adm-label'>" + esc(idea.name) + "<small>" + esc(idea.when) + "</small></div><a class='adm-hint' style='color:var(--ms-link)' href='#" + idea.id + "'>" + idea.players + " from players</a></div></section>";
  }
  async function showOverview() {
    var mine = ++turn;
    var data = await loadAll(mine);
    if (!data) return;
    $("main").innerHTML = overviewHtml(data);
    setBrief("For AI · all sounds", data.brief);
    $("gate").innerHTML = "";
    $("page").hidden = false;
  }

  function entryHtml(e, labels) {
    var r = RATING[e.rating];
    var facts = e.reasons.map(function (x) { return labels[x]; });
    if (e.volume !== null) facts.push("volume " + e.volume);
    return "<article class='snd-entry" + (e.review === "skipped" ? " is-skipped" : "") + "'><div class='snd-entry__top'>" + admIdentImg(e.wallet) + link(e) + "<small>P" + e.number + "</small>" +
      (r ? "<span class='adm-badge" + (r[1] ? " adm-badge--" + r[1] : "") + "' style='text-transform:none'>" + r[0] + "</span>" : "") +
      (e.current ? "" : "<span class='adm-tag'>Earlier version</span>") + "<small>" + admDate(e.updatedAt) + "</small></div>" +
      (e.comment ? "<p>" + esc(e.comment) + "</p>" : "") +
      "<div class='snd-entry__foot'><small>" + esc(facts.join(" · ")) + "</small><div class='adm-seg' role='group' aria-label='Review'>" +
      REVIEW.map(function (v) { return "<button type='button' data-entry='" + e.id + "' data-review='" + v[0] + "' aria-pressed='" + (v[0] === e.review) + "'>" + v[1] + "</button>"; }).join("") +
      "</div></div></article>";
  }
  async function showSound(id) {
    var mine = ++turn;
    var both = await Promise.all([admApi("/api/admin/sound/" + encodeURIComponent(id)), loadAll(mine)]);
    var out = both[0];
    if (mine !== turn || !both[1]) return;
    if (out.status === 404) { location.hash = ""; return; }
    if (!out.ok) { gate(out.status || "network error"); return; }
    var s = out.body.sound, list = out.body.entries;
    $("main").innerHTML = "<a class='snd-back' href='#'>← All sounds</a><section class='adm-card'><div class='adm-head'><h2>" + esc(s.name) + "</h2>" + (s.players && s.kind !== "general" ? mix(s.ratings) : "") + "</div>" +
      "<div class='adm-body'><p class='adm-hint'>" + esc(s.when) + ". <b>Used</b> marks feedback that shaped a sound, for credit. <b>Skip</b> leaves it out of the numbers and the AI text.</p></div>" +
      (list.length ? list.map(function (e) { return entryHtml(e, out.body.reasonLabels); }).join("") : "<p class='adm-empty'>No feedback yet</p>") +
      (out.body.total > list.length ? "<p class='adm-empty'>The newest " + list.length + " of " + out.body.total + " are shown</p>" : "") + "</section>";
    setBrief("For AI · " + s.name, out.body.brief);
    $("gate").innerHTML = "";
    $("page").hidden = false;
    admLoadIdenticons($("main"));
  }

  $("main").addEventListener("click", async function (e) {
    var b = e.target.closest("[data-review]");
    var tr = e.target.closest("tr[data-href]");
    if (tr && !e.target.closest("a")) { location.hash = tr.dataset.href; return; }
    if (!b || b.getAttribute("aria-pressed") === "true") return;
    b.disabled = true;
    var out = await admApi("/api/admin/sound/feedback/" + b.dataset.entry + "/review", "POST", { review: b.dataset.review });
    b.disabled = false;
    if (!out.ok) { admToast(admError(out), true); return; }
    if (location.hash.length > 1) void showSound(location.hash.slice(1));
  });
  $("copyBrief").addEventListener("click", function () { copy($("brief").value, "Copied for AI"); });
  $("credits").addEventListener("click", function (e) { if (e.target.closest("#copyCredits")) copy(creditsText(), "Names copied"); });

  function route() {
    var id = location.hash.slice(1);
    window.scrollTo(0, 0);
    void (id ? showSound(id) : showOverview());
  }
  window.addEventListener("hashchange", route);
  if (readAuthToken()) route(); else gate(0);
})();
  </script>
</body>
</html>`;
}
