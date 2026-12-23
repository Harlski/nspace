import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/land` - land payments that came too late and need a refund. */
export function adminLandPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Land - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    #panel.ms-panel { max-width: 48rem; }
    .hint { font-size: 0.8rem; color: #8b9cb3; line-height: 1.5; margin: 0 0 0.9rem; }
    .err { color: #f87171; font-size: 0.82rem; }
    .late { margin: 0 0 0.8rem; padding: 0.85rem 1rem; border: 1px solid #263348; border-radius: 10px; background: #0f1622; font-size: 0.84rem; line-height: 1.6; }
    .late--picked { border-color: #E9B213; }
    .late--done { opacity: 0.6; }
    .late b { font-size: 1rem; }
    .late .mono { overflow-wrap: anywhere; font-size: 0.78rem; color: #b8c5d9; }
    .late button { margin-top: 0.5rem; background: var(--ms-accent); color: #eef6ff; border: 1px solid var(--ms-accent-hover-border); border-radius: 6px; padding: 0.4rem 0.75rem; cursor: pointer; font: inherit; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("land")}
  <h1 class="ms-doc-title">Land: late payments</h1>
  <div id="panel" class="ms-panel">Loading…</div>
  <script>
    var picked = new URLSearchParams(location.search).get("order");
    var panel = document.getElementById("panel");
    function readAuthToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
      return sessionStorage.getItem("nspace_analytics_auth_token") || sessionStorage.getItem("nspace_pending_payouts_token") || "";
    }
    function esc(s) {
      return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    function nim(luna) { return (Number(luna) / 100000).toLocaleString("en-US", { maximumFractionDigits: 5 }) + " NIM"; }
    function when(ms) { return new Date(ms).toLocaleString(); }
    function orderHtml(o) {
      return "<div class='late" + (o.id === picked ? " late--picked" : "") + (o.refundedAt ? " late--done" : "") + "' id='o-" + esc(o.id) + "'>" +
        "<b>" + nim(o.amountLuna) + "</b> for " + o.tiles + " tiles in " + esc(o.roomName) + ", ordered " + esc(when(o.createdAt)) + "<br/>" +
        "Refund to <a href='/admin/user/" + encodeURIComponent(o.owner) + "' style='color:#7ab8ff'>" + esc(o.ownerName) + "</a><br/>" +
        "<span class='mono'>" + esc(o.owner) + "</span>" +
        (o.txHash ? "<br/><span class='mono'>Paid in tx " + esc(o.txHash) + "</span>" : "") + "<br/>" +
        (o.refundedAt ? "Marked refunded " + esc(when(o.refundedAt)) : "<button type='button' data-done='" + esc(o.id) + "'>Mark as refunded</button>") +
        "</div>";
    }
    async function load() {
      var token = readAuthToken();
      if (!token) {
        panel.innerHTML = "<p class='err'>Not signed in.</p><p class='hint'>Open <a href='/admin'>Admin</a>, sign in, then return here.</p>";
        return;
      }
      try {
        var r = await fetch("/api/admin/land/late", { headers: { authorization: "Bearer " + token }, cache: "no-store" });
        if (!r.ok) {
          panel.innerHTML = "<p class='err'>" + (r.status === 403 ? "Server admin wallet only." : "Failed to load (" + r.status + ").") + "</p>";
          return;
        }
        var orders = (await r.json()).orders;
        panel.innerHTML =
          "<p class='hint'>These players paid after their reservation ran out and someone else had bought the land. Send the NIM back from your wallet, then mark it here. Marking sends nothing by itself.</p>" +
          (orders.length ? orders.map(orderHtml).join("") : "<p>No late payments.</p>");
        var el = picked && document.getElementById("o-" + picked);
        if (el) el.scrollIntoView({ block: "center" });
        panel.querySelectorAll("[data-done]").forEach(function (b) {
          b.addEventListener("click", async function () {
            if (!confirm("Have you sent the NIM back? This only marks it as done.")) return;
            b.disabled = true;
            var pr = await fetch("/api/admin/land/late/" + encodeURIComponent(b.dataset.done) + "/refunded", {
              method: "POST",
              headers: { authorization: "Bearer " + token },
            }).catch(function () { return null; });
            if (pr && pr.ok) return load();
            b.disabled = false;
            alert("That did not work. Try again.");
          });
        });
      } catch (e) {
        panel.innerHTML = "<p class='err'>Network error.</p>";
      }
    }
    void load();
  </script>
</body>
</html>`;
}
