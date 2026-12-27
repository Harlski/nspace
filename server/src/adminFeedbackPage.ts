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

/** HTML shell for `/admin/feedback` (data via admin feedback APIs). An open ticket is in the URL hash. */
export function adminFeedbackPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Feedback - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
    ${adminPlayerLinkCss()}
    .fb-preview { width: 60%; overflow-wrap: anywhere; }
    .fb-preview a { color: #e6edf7; text-decoration: none; }
    .fb-preview small { display: none; margin-top: 0.15rem; font-size: 0.76rem; font-weight: 400; color: #8b9cb3; }
    @media (max-width: 640px) {
      .fb-preview small { display: block; }
      .fb-preview a { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    }
    .fb-back { display: inline-block; margin: 0 0 0.75rem; font-size: 0.84rem; color: var(--ms-link); text-decoration: none; }
    .fb-player { display: flex; align-items: center; gap: 0.6rem; font-size: 0.9rem; }
    .ms-site .fb-player .ident { width: 36px; height: 36px; }
    .fb-player small { display: block; font-size: 0.74rem; font-weight: 400; color: #8b9cb3; }
    .fb-msg { margin: 0 0 0.6rem; padding: 0.55rem 0.75rem; border-radius: 10px; background: #0b1119; font-size: 0.86rem; font-weight: 400; }
    .fb-msg--admin { margin-left: 2rem; background: #12283f; }
    .fb-msg__meta { margin-bottom: 0.2rem; font-size: 0.74rem; color: #8b9cb3; }
    .fb-msg__meta a[href^="/replay"] { color: #7ab8ff; }
    .fb-msg__body { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.5; color: #d8e2f0; }
    .fb-quote { margin: 0.7rem 0 0; padding: 0.5rem 0.7rem; border-radius: 8px; background: #2a2010; font-size: 0.84rem; font-weight: 400; color: #f5e6c8; white-space: pre-wrap; overflow-wrap: anywhere; }
    .fb-history { max-height: 14rem; overflow: auto; margin-top: 0.7rem; font-size: 0.78rem; font-weight: 400; color: #b8c5d9; }
    .fb-history div { padding: 0.25rem 0.4rem; border-radius: 6px; overflow-wrap: anywhere; }
    .fb-history .is-reported { background: #2a2010; color: #f5e6c8; }
    .fb-history span { color: #8b9cb3; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("feedback")}
  <h1 class="ms-doc-title">Feedback</h1>
  <div id="gate"></div>
  <div id="inbox" hidden>
    <div class="adm-bar">
      <div class="adm-seg" id="status"></div>
      <select class="adm-input" id="kind" aria-label="Kind">
        <option value="">All kinds</option><option value="bug">Bugs</option><option value="feature">Features</option><option value="suggestion">Suggestions</option>
      </select>
      <input class="adm-input adm-input--grow" id="player" type="search" placeholder="Username or wallet" aria-label="Username or wallet" autocomplete="off"/>
    </div>
    <section class="adm-card" id="list"></section>
  </div>
  <div id="ticket" hidden></div>
  <script>
(function () {
  ${adminUiClientJs()}
  ${adminPlayerLinkClientJs()}
  var PER_PAGE = 20;
  var STATUS = [["", "All"], ["open", "Open"], ["answered", "Answered"], ["integrated", "Integrated"], ["closed", "Closed"]];
  var TONE = { open: "blue", answered: "amber", integrated: "green" };
  var status = "";
  var page = 0;
  /** Only the latest request may draw: filters and tickets can be switched faster than they load. */
  var turn = 0;
  function $(id) { return document.getElementById(id); }
  function badge(s) { return "<span class='adm-badge" + (TONE[s] ? " adm-badge--" + TONE[s] : "") + "'>" + esc(s || "open") + "</span>"; }
  function link(wallet, username, name) { return adminPlayerLinkHtml({ wallet: wallet, username: username, displayName: name }); }
  function playerHtml(wallet, username, name, note) {
    return "<div class='fb-player'>" + admIdentImg(wallet) + "<div>" + link(wallet, username, name) + "<small>" + esc(note) + "</small></div></div>";
  }
  function gate(code) {
    $("inbox").hidden = $("ticket").hidden = true;
    $("gate").innerHTML = admGate(code);
  }

  function rowHtml(t) {
    return "<tr data-href='#" + esc(t.id) + "'><td>" + badge(t.status) + "</td>" +
      "<td class='fb-preview'><a href='#" + esc(t.id) + "'>" + esc(t.preview || "(empty)") + "</a><small>" + esc(t.displayName) + " · " + esc(t.kind) + "</small></td>" +
      "<td class='adm-nowrap adm-hide-sm'>" + admIdentImg(t.wallet) + link(t.wallet, t.username, t.displayName) + "</td>" +
      "<td class='adm-dim adm-hide-sm'>" + esc(t.kind) + "</td>" +
      "<td class='adm-dim adm-nowrap'>" + admDate(t.updatedAtMs) + "</td></tr>";
  }
  async function showInbox() {
    var mine = ++turn;
    $("status").innerHTML = STATUS.map(function (s) {
      return "<button type='button' data-status='" + s[0] + "' aria-pressed='" + (s[0] === status) + "'>" + s[1] + "</button>";
    }).join("");
    var q = new URLSearchParams({ limit: PER_PAGE, offset: page * PER_PAGE, status: status, kind: $("kind").value, wallet: $("player").value.trim() });
    var out = await admApi("/api/admin/feedback?" + q);
    if (mine !== turn) return;
    if (!out.ok) { gate(out.status || "network error"); return; }
    var tickets = out.body.tickets || [];
    if (!tickets.length && page > 0) { page = 0; void showInbox(); return; }
    $("list").innerHTML = tickets.length
      ? "<table class='adm-table'><thead><tr><th>Status</th><th>Message</th><th class='adm-hide-sm'>Player</th><th class='adm-hide-sm'>Kind</th><th>Updated</th></tr></thead><tbody>" +
        tickets.map(rowHtml).join("") + "</tbody></table>" + admPager(page, Math.ceil((out.body.total || 0) / PER_PAGE))
      : "<p class='adm-empty'>No tickets</p>";
    $("gate").innerHTML = "";
    $("ticket").hidden = true;
    $("inbox").hidden = false;
    admLoadIdenticons($("list"));
  }

  function reportHtml(ctx) {
    if (!ctx || typeof ctx !== "object") return "";
    var quoted = String(ctx.reportedMessage || "").trim();
    var history = (Array.isArray(ctx.reportedUserChatHistory) ? ctx.reportedUserChatHistory.slice() : [])
      .sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    return "<section class='adm-card'><h2>Reported player</h2><div class='adm-body'>" +
      (ctx.reportedWallet ? playerHtml(ctx.reportedWallet, ctx.reportedUsername, ctx.reportedDisplayName, adminWalletShort(ctx.reportedWallet)) : "") +
      (quoted ? "<div class='fb-quote'>" + esc(quoted) + "</div>" : "") +
      (history.length
        ? "<div class='fb-history'>" + history.map(function (l) {
            var hit = quoted && l.text === quoted && (!ctx.reportedAtMs || Math.abs((l.at || 0) - ctx.reportedAtMs) < 5000);
            return "<div" + (hit ? " class='is-reported'" : "") + "><span>" + admDate(l.at) + "</span> " + esc(l.text) + "</div>";
          }).join("") + "</div>"
        : "<p class='adm-hint' style='margin-top:0.6rem'>No recent chat was saved</p>") + "</div></section>";
  }
  function ticketHtml(t) {
    var msgs = (t.messages || []).slice().sort(function (a, b) { return (a.createdAtMs || 0) - (b.createdAtMs || 0); });
    return "<a class='fb-back' href='#'>← Inbox</a><div class='adm-cols adm-cols--side'><section class='adm-card'>" +
      "<div class='adm-head'><h2>" + esc(t.kind) + (t.source === "report" ? " · report" : "") + "</h2>" + badge(t.status) + "</div><div class='adm-body'>" +
      msgs.map(function (m) {
        return "<div class='fb-msg" + (m.isAdmin ? " fb-msg--admin" : "") + "'><div class='fb-msg__meta'>" +
          (m.isAdmin ? "Admin" : link(m.authorWallet, m.authorUsername, m.authorDisplayName)) + " · " + admDate(m.createdAtMs) +
          (m.isAdmin || !m.createdAtMs ? "" : " · <a href='/replay.html?" + esc(new URLSearchParams({ player: m.authorWallet, at: m.createdAtMs })) + "'>Watch what happened</a>") +
          "</div><div class='fb-msg__body'>" + esc(m.body) + "</div></div>";
      }).join("") +
      "<textarea class='adm-text' id='reply' rows='4' maxlength='700' placeholder='Reply' aria-label='Reply'></textarea>" +
      "<div class='adm-bar' style='margin:0.5rem 0 0'><button type='button' class='adm-btn' data-do='reply'>Send reply</button></div></div></section><div>" +
      "<section class='adm-card'><h2>From</h2><div class='adm-body'>" + playerHtml(t.wallet, t.username, t.displayName, adminWalletShort(t.wallet)) + "</div></section>" +
      "<section class='adm-card'><h2>Mark as</h2><div class='adm-body'><div class='adm-seg'>" +
      STATUS.slice(2).map(function (s) { return "<button type='button' data-do='status' data-value='" + s[0] + "' aria-pressed='" + (s[0] === t.status) + "'>" + s[1] + "</button>"; }).join("") + "</div>" +
      (t.rewardLuna ? "<p class='adm-hint' style='margin-top:0.7rem'>Rewarded " + esc(Number(t.rewardLuna) / 100000) + " NIM</p>"
        : t.status === "integrated"
          ? "<div class='adm-bar' style='margin:0.7rem 0 0'><input class='adm-input' type='number' id='nim' min='0.1' max='2' step='0.01' value='0.25' aria-label='NIM reward'/><button type='button' class='adm-btn' data-do='reward'>Send NIM</button></div>"
          : "") + "</div></section>" + reportHtml(t.reportContext) + "</div></div>";
  }
  async function showTicket(id) {
    var mine = ++turn;
    var out = await admApi("/api/admin/feedback/" + encodeURIComponent(id));
    if (mine !== turn) return;
    if (out.status === 404) { admToast("Ticket not found", true); location.hash = ""; return; }
    if (!out.ok || !out.body.ticket) { gate(out.status || "network error"); return; }
    $("ticket").innerHTML = ticketHtml(out.body.ticket);
    $("gate").innerHTML = "";
    $("inbox").hidden = true;
    $("ticket").hidden = false;
    admLoadIdenticons($("ticket"));
  }
  $("ticket").addEventListener("click", async function (e) {
    var b = e.target.closest("[data-do]");
    if (!b) return;
    var id = location.hash.slice(1);
    var path = "/api/admin/feedback/" + id;
    var out;
    if (b.dataset.do === "reply") {
      var text = $("reply").value.trim();
      if (!text) return;
      b.disabled = true;
      out = await admApi(path + "/messages", "POST", { message: text });
    } else if (b.dataset.do === "status") {
      if ($("reply").value.trim() && !confirm("Discard the reply you started?")) return;
      b.disabled = true;
      out = await admApi(path, "PATCH", { status: b.dataset.value });
    } else {
      var nim = Number($("nim").value);
      if (!(nim >= 0.1 && nim <= 2)) { admToast("Enter 0.1 to 2 NIM", true); return; }
      if (!confirm("Send " + nim + " NIM to this player?")) return;
      b.disabled = true;
      out = await admApi(path + "/reward", "POST", { amountNim: nim });
    }
    b.disabled = false;
    if (!out.ok) { admToast(admError(out), true); return; }
    admToast(b.dataset.do === "status" ? "Saved" : "Sent");
    if (location.hash.slice(1) === id) void showTicket(id);
  });

  function route() {
    var id = location.hash.slice(1);
    window.scrollTo(0, 0);
    void (id ? showTicket(id) : showInbox());
  }
  $("status").addEventListener("click", function (e) {
    var b = e.target.closest("[data-status]");
    if (b) { status = b.dataset.status; page = 0; void showInbox(); }
  });
  $("kind").addEventListener("change", function () { page = 0; void showInbox(); });
  $("player").addEventListener("change", function () { page = 0; void showInbox(); });
  $("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-page]");
    var tr = e.target.closest("tr[data-href]");
    if (b) { page = Number(b.dataset.page); void showInbox(); }
    else if (tr && !e.target.closest("a")) location.hash = tr.dataset.href;
  });
  window.addEventListener("hashchange", route);
  if (readAuthToken()) route(); else gate(0);
})();
  </script>
</body>
</html>`;
}
