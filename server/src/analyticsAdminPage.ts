import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import {
  adminPlayerLinkClientJs,
  adminPlayerLinkCss,
} from "./adminPlayerLinkSnippet.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";
import { nimiqHexLoaderSvg } from "./nimiqHexLoaderMarkup.js";

export function analyticsAdminPageHtml(): string {
  const msSigningHexSpinner = JSON.stringify(nimiqHexLoaderSvg("ms-spinner"));
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminPlayerLinkCss()}
    ${adminUiCss()}
    .adm-table .mono { font-size: 0.8rem; font-weight: 400; }
    .admin-payout-wallet-sub { color: #8b9cb3; }
    .admin-tablewrap { max-height: min(55vh, 520px); overflow: auto; }
    .admin-msg { margin: 0 0 1rem; padding: 0.6rem 0.9rem; border-radius: 10px; background: #14352a; font-size: 0.84rem; color: #bbf7d0; }
    .admin-msg--err { background: #3f1d1f; color: #fecaca; }
    .admin-wallet .ident { width: 24px; height: 24px; flex: none; }
    .admin-wallet .mono { flex: 1; min-width: 0; font-size: 0.8rem; font-weight: 400; overflow-wrap: anywhere; }
    .admin-payout-confirm-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
      background: rgba(0, 0, 0, 0.55);
      box-sizing: border-box;
    }
    .admin-payout-confirm-dialog {
      width: 100%;
      max-width: 22rem;
      background: #131b27;
      border: 1px solid #2d3c52;
      border-radius: 12px;
      padding: 1.15rem 1.25rem 1.2rem;
      box-shadow: 0 20px 48px rgba(0, 0, 0, 0.5);
    }
    .admin-payout-confirm-dialog h3 {
      margin: 0 0 0.85rem;
      font-size: 1rem;
      font-weight: 700;
      color: #e6edf3;
    }
    .admin-payout-confirm-peer {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .admin-payout-confirm-peer .ident {
      width: 48px;
      height: 48px;
      border-radius: 10px;
      flex-shrink: 0;
      object-fit: cover;
      background: #1f2a3a;
      border: 1px solid #2d3c52;
    }
    .admin-payout-confirm-peer .ident--ph {
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 0.65rem;
      color: #6b7d95;
    }
    .admin-payout-confirm-addr {
      font-size: 0.95rem;
      font-weight: 600;
      color: #dbe6f4;
      letter-spacing: 0.02em;
    }
    .admin-payout-confirm-amt {
      margin-top: 0.35rem;
      font-size: 0.88rem;
      color: #9fb0c7;
    }
    .admin-payout-confirm-amt strong {
      color: #f0f4f8;
      font-size: 1.05rem;
    }
    .admin-payout-confirm-jobs {
      margin-top: 0.2rem;
      font-size: 0.76rem;
      color: #6b7d95;
    }
    .admin-payout-confirm-actions {
      display: flex;
      gap: 0.45rem;
      justify-content: flex-end;
      flex-wrap: wrap;
    }
    .admin-payout-confirm-actions button {
      cursor: pointer;
      border-radius: 8px;
      padding: 0.42rem 0.75rem;
      font: inherit;
      font-size: 0.82rem;
    }
    .admin-payout-confirm-cancel {
      background: transparent;
      border: 1px solid #3d4f66;
      color: #c8d4e4;
    }
    .admin-payout-confirm-cancel:hover {
      border-color: #5a6d88;
      color: #eef6ff;
    }
    .admin-payout-confirm-send {
      background: var(--ms-accent);
      border: 1px solid var(--ms-accent-hover-border);
      color: #eef6ff;
    }
    .admin-payout-confirm-send:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .admin-payout-memo { max-width: 15rem; font-weight: 400; color: #9fb0c7; overflow-wrap: anywhere; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("admin")}
  <h1 id="adminDocTitle" class="ms-doc-title">Admin</h1>
  <div id="panel" class="ms-panel">Loading...</div>
  <script>
    var MS_SIGNING_HEX_SPINNER = ${msSigningHexSpinner};
    var AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];
    var AUTH_ADDR_KEY = "nspace_analytics_auth_addr";
    function writeAuthToken(token) {
      for (var j = 0; j < AUTH_KEYS.length; j++) {
        sessionStorage.setItem(AUTH_KEYS[j], token);
      }
      var addr = sessionStorage.getItem(AUTH_ADDR_KEY) || "";
      if (typeof window.__nsSaveMainSiteAuth === "function") {
        window.__nsSaveMainSiteAuth(token, addr);
      }
    }
    function clearAuthSession() {
      if (typeof window.__nsClearMainSiteAuth === "function") {
        window.__nsClearMainSiteAuth();
      } else {
        for (var k = 0; k < AUTH_KEYS.length; k++) {
          sessionStorage.removeItem(AUTH_KEYS[k]);
        }
        sessionStorage.removeItem(AUTH_ADDR_KEY);
      }
    }
    ${adminUiClientJs()}
    ${adminPlayerLinkClientJs()}
    function normalizeWallet(v) {
      return String(v || "").replace(/\\s+/g, " ").trim();
    }
    function walletConnectAs(walletId) {
      var c = String(walletId || "").replace(/\\s+/g, "").toUpperCase();
      if (c.length <= 8) return c;
      return c.slice(0, 4) + c.slice(-4);
    }
    function playerLabel(walletId, displayName) {
      var name = displayName != null && String(displayName).trim() ? String(displayName).trim() : "";
      if (name) return name;
      return walletConnectAs(walletId);
    }
    function playerCell(walletId, displayName, identicon, username) {
      var w = String(walletId || "");
      var label = playerLabel(w, displayName);
      var sub = label !== walletConnectAs(w) ? walletConnectAs(w) : "";
      var img = identicon
        ? "<img class='ident' src='" + esc(identicon) + "' alt='' width='22' height='22'/>"
        : "";
      var subHtml = sub
        ? " <span class='mono admin-payout-wallet-sub' title='" + esc(w) + "'>" + esc(sub) + "</span>"
        : "";
      return (
        img +
        adminPlayerLinkHtml({
          wallet: w,
          username: username,
          displayName: label,
        }) +
        subHtml
      );
    }
    function adminPvAnonHint(anonReason) {
      var a = String(anonReason || "legacy");
      if (a === "no_token") {
        return "Not signed in";
      }
      if (a === "invalid_session") {
        return "Expired session";
      }
      if (a === "not_on_allowlist") {
        return "No access to analytics";
      }
      return "Anonymous";
    }
    function parseJwtSub(token) {
      try {
        var p = String(token || "").split(".")[1] || "";
        if (!p) return "";
        var json = atob(p.replace(/-/g, "+").replace(/_/g, "/"));
        var obj = JSON.parse(json);
        return String(obj.sub || "");
      } catch {
        return "";
      }
    }
    function toB64(u8) {
      var s = "";
      for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
      return btoa(s);
    }
    var adminSigningDotsTimer = null;
    function walletSigningMarkup() {
      return (
        "<div class='ms-wallet-signing ms-wallet-signing--column' role='status' aria-live='polite'>" +
        MS_SIGNING_HEX_SPINNER +
        "<p class='ms-signing-in-line'>" +
        "<span class='ms-signing-static'>Signing in</span>" +
        "<span class='ms-signing-dots-live' aria-hidden='true'>.</span>" +
        "</p>" +
        "<span class='ms-sr-only'>Signing in</span>" +
        "</div>"
      );
    }
    function stopAdminSigningDots() {
      if (adminSigningDotsTimer) {
        clearInterval(adminSigningDotsTimer);
        adminSigningDotsTimer = null;
      }
    }
    function startAdminSigningDotsIn(root) {
      stopAdminSigningDots();
      var el = root.querySelector(".ms-signing-dots-live");
      if (!el) return;
      var states = [".", "..", "...", "."];
      var i = 0;
      el.textContent = states[0];
      adminSigningDotsTimer = setInterval(function () {
        i = (i + 1) % states.length;
        el.textContent = states[i];
      }, 400);
    }
    function isSigningUserCancelledError(e) {
      var m = String((e && e.message) || e || "").toLowerCase();
      return (
        m.indexOf("connection was closed") !== -1 ||
        m.indexOf("user closed") !== -1 ||
        m.indexOf("user denied") !== -1 ||
        m.indexOf("rejected") !== -1 ||
        m.indexOf("aborted") !== -1 ||
        m.indexOf("cancelled") !== -1 ||
        m.indexOf("canceled") !== -1
      );
    }
    async function runWalletLogin() {
      var panel = document.getElementById("panel");
      stopAdminSigningDots();
      if (panel) {
        panel.innerHTML = walletSigningMarkup();
        startAdminSigningDotsIn(panel);
      }
      try {
        var extraTpAck = undefined;
        var verified = null;
        var lastPayload = null;
        retryTpAck: while (true) {
          var nonceResp = await fetch("/api/auth/nonce");
          if (!nonceResp.ok) throw new Error("nonce_failed");
          var nonceJson = await nonceResp.json();
          var nonce = String(nonceJson.nonce || "");
          var message = "Login:v1:" + nonce;
          lastPayload = await window.__nsMainSiteSignLoginPayload(nonce, message);
          var verifyPayload = window.nspaceTermsPrivacyVerifyPayload(lastPayload, extraTpAck);
          var verifyResp = await window.nspacePostAuthVerify(verifyPayload);
          if (verifyResp.ok) {
            window.nspaceTermsPrivacyPersistLocal();
            verified = await verifyResp.json();
            break retryTpAck;
          }
          var errBody = await verifyResp.json().catch(function () {
            return {};
          });
          if (
            verifyResp.status === 403 &&
            (errBody.error === "terms_privacy_ack_required" || errBody.error === "legal_consent_required")
          ) {
            await window.nspaceShowTermsPrivacyAckBarrier();
            extraTpAck = window.NSPACE_TERMS_PRIVACY_DOCS_VERSION;
            continue;
          }
          throw new Error(String(errBody.error || "verify_failed"));
        }
        var token = String(verified.token || "");
        var address = String(verified.address || (lastPayload && lastPayload.signer) || "");
        if (!token) throw new Error("missing_token");
        if (address) sessionStorage.setItem(AUTH_ADDR_KEY, address);
        writeAuthToken(token);
        stopAdminSigningDots();
        window.location.reload();
      } catch (e) {
        stopAdminSigningDots();
        if (panel) {
          if (isSigningUserCancelledError(e)) {
            panel.innerHTML =
              "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
              "<div class='ms-auth-gate-msg'>You must be signed in.</div>" +
              "</div>";
          } else {
            panel.innerHTML =
              "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
              "<div class='ms-auth-gate-msg'>Sign-in could not be completed.</div>" +
              "</div>" +
              "<p class='ms-summary' style='text-align:center;margin:0.65rem 0 0'>" +
              "<a class='ms-link-expl' href='/analytics'>Open Analytics</a></p>";
          }
        }
      }
    }
    async function refreshAuthTopbar() {
      if (typeof window.__nsRenderMainSiteAuthTopbar === "function") {
        await window.__nsRenderMainSiteAuthTopbar();
      }
    }
    async function fetchAnalyticsAuthStatus(token) {
      try {
        var r = await fetch("/api/analytics/auth-status", {
          headers: { authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (!r.ok) throw new Error("auth_status_failed");
        var j = await r.json();
        return {
          analyticsAuthorized: Boolean(j.analyticsAuthorized),
          analyticsManager: Boolean(j.analyticsManager),
        };
      } catch {
        return { analyticsAuthorized: false, analyticsManager: false };
      }
    }
    async function load() {
      var panel = document.getElementById("panel");
      var docTitle = document.getElementById("adminDocTitle");
      if (!panel) return;
      var token = readAuthToken();
      var signed = sessionStorage.getItem(AUTH_ADDR_KEY) || "";
      if (!signed) signed = parseJwtSub(token);
      if (signed) sessionStorage.setItem(AUTH_ADDR_KEY, signed);
      if (!token) {
        if (docTitle) docTitle.hidden = true;
        await refreshAuthTopbar();
        panel.innerHTML =
          "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
          "<div class='ms-auth-gate-msg'>You must be signed in.</div>" +
          "</div>";
        return;
      }
      var jwtExpired =
        typeof window.__nsMainSiteJwtExpired === "function" && window.__nsMainSiteJwtExpired(token);
      if (jwtExpired) {
        if (docTitle) docTitle.hidden = false;
        await refreshAuthTopbar();
        panel.innerHTML =
          "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
          "<div class='ms-auth-gate-msg'>Your session has expired. Use <strong>Sign in again</strong> above.</div>" +
          "</div>";
        if (typeof window.__nsRefreshMainSiteNavFromSession === "function") {
          window.__nsRefreshMainSiteNavFromSession();
        }
        return;
      }
      if (docTitle) docTitle.hidden = false;
      var wallets = [];
      var pageViewsByDay = [];
      var pageViewsRecent = [];
      var payoutAdmin = null;
      var quickPayoutTab = "payable";
      async function refreshPayoutAdmin() {
        try {
          var pr = await fetch("/api/nim/payouts?adminPanel=1", {
            headers: { authorization: "Bearer " + token },
            cache: "no-store",
          });
          if (pr.ok) {
            payoutAdmin = await pr.json();
          } else {
            payoutAdmin = null;
          }
        } catch (e) {
          payoutAdmin = null;
        }
      }
      function adminPayoutModalOnEsc(e) {
        if (e.key !== "Escape") return;
        if (!document.getElementById("adminManualPayoutModal")) return;
        closeAdminManualPayoutModal();
      }
      function closeAdminManualPayoutModal() {
        var m = document.getElementById("adminManualPayoutModal");
        if (m) {
          document.removeEventListener("keydown", adminPayoutModalOnEsc);
          m.remove();
        }
      }
      function openAdminManualPayoutModal(wallet, amountNim, jobCount, displayLabel, onSend) {
        closeAdminManualPayoutModal();
        var addrShort = displayLabel || walletConnectAs(wallet);
        var backdrop = document.createElement("div");
        backdrop.id = "adminManualPayoutModal";
        backdrop.className = "admin-payout-confirm-backdrop";
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");
        backdrop.setAttribute("aria-labelledby", "adminManualPayoutTitle");
        backdrop.innerHTML =
          "<div class='admin-payout-confirm-dialog'>" +
          "<h3 id='adminManualPayoutTitle'>Confirm payout</h3>" +
          "<div class='admin-payout-confirm-peer'>" +
          "<img id='adminManualPayoutIdent' class='ident' alt='' width='48' height='48' hidden/>" +
          "<div id='adminManualPayoutIdentPh' class='ident ident--ph' aria-hidden='true'>···</div>" +
          "<div>" +
          "<div class='admin-payout-confirm-addr mono' title='" +
          esc(wallet) +
          "'>" +
          esc(addrShort) +
          "</div>" +
          "<div class='admin-payout-confirm-amt'><strong>" +
          esc(amountNim) +
          "</strong> NIM total</div>" +
          "<div class='admin-payout-confirm-jobs'>" +
          esc(String(jobCount)) +
          " pending job" +
          (Number(jobCount) === 1 ? "" : "s") +
          " will be removed from the queue.</div>" +
          "</div></div>" +
          "<div class='admin-payout-confirm-actions'>" +
          "<button type='button' class='admin-payout-confirm-cancel' data-payout-cancel>Cancel</button>" +
          "<button type='button' class='admin-payout-confirm-send' data-payout-send>Send payout</button>" +
          "</div></div>";
        document.body.appendChild(backdrop);
        document.addEventListener("keydown", adminPayoutModalOnEsc);
        var img = backdrop.querySelector("#adminManualPayoutIdent");
        var ph = backdrop.querySelector("#adminManualPayoutIdentPh");
        void (async function () {
          var url = await admIdenticon(wallet);
          if (url && img) {
            img.src = url;
            img.removeAttribute("hidden");
            if (ph) ph.style.display = "none";
          }
        })();
        backdrop.addEventListener("click", function (ev) {
          if (ev.target === backdrop) closeAdminManualPayoutModal();
        });
        backdrop.querySelector("[data-payout-cancel]").addEventListener("click", function () {
          closeAdminManualPayoutModal();
        });
        backdrop.querySelector("[data-payout-send]").addEventListener("click", function () {
          var sendBtn = backdrop.querySelector("[data-payout-send]");
          var cancelBtn = backdrop.querySelector("[data-payout-cancel]");
          if (sendBtn) sendBtn.disabled = true;
          if (cancelBtn) cancelBtn.disabled = true;
          closeAdminManualPayoutModal();
          void onSend();
        });
      }
      function adminAnalyticsViewsChart(rows) {
        var list = rows || [];
        return "<section class='adm-card'><h2>Analytics visits, " + (list.length || 14) + " days</h2><div class='adm-body'>" +
          (list.length
            ? admBars(
                list.map(function (r) { return Number(r.views || 0); }),
                list.map(function (r) { return r.dayUtc + " · " + Number(r.views || 0) + (Number(r.views) === 1 ? " visit" : " visits"); }),
                "",
                "<div class='adm-chart__days' style='grid-template-columns:repeat(" + list.length + ",minmax(0,1fr))'>" +
                  list.map(function (r) { return "<span>" + esc(String(r.dayUtc || "").slice(8)) + "</span>"; }).join("") + "</div>"
              )
            : "<p class='adm-empty'>No data</p>") + "</div></section>";
      }
      function adminPayoutQueueSection(p) {
        if (!p || p.mode !== "admin") {
          return (
            "<section class='adm-card' id='admin-quick-payout'><h2>Quick payout</h2><p class='adm-empty'>Could not load the queue</p></section>"
          );
        }
        var rows = Array.isArray(p.rows) ? p.rows : [];
        var hist = Array.isArray(p.historyRows) ? p.historyRows : [];
        var byRec = Array.isArray(p.pendingByRecipient) ? p.pendingByRecipient : [];
        var byRecHeld = Array.isArray(p.pendingByRecipientMiningHeld)
          ? p.pendingByRecipientMiningHeld
          : [];
        var pendingN = Number(p.pendingTotal != null ? p.pendingTotal : rows.length) || 0;
        var heldN =
          Number(
            p.miningHeldPendingTotal != null
              ? p.miningHeldPendingTotal
              : byRecHeld.reduce(function (n, r) {
                  return n + (Number(r.jobCount) || 0);
                }, 0)
          ) || 0;
        var allSent = Boolean(p.allSent);
        var msg = p.message != null ? String(p.message) : "";
        var histThead =
          "<thead><tr><th>Player</th><th>NIM</th><th>Sent</th><th class='adm-hide-sm'>Transaction</th></tr></thead>";
        function histTableBody() {
          return hist
            .map(function (r) {
              var w = r.walletId != null ? String(r.walletId) : "";
              var ident = r.identicon ? String(r.identicon) : "";
              var tx = r.txHash != null ? String(r.txHash) : "";
              var txCell = tx
                ? "<a class='ms-link-expl mono' href='https://nimiq.watch/#" +
                  esc(tx) +
                  "' target='_blank' rel='noopener noreferrer'>" +
                  esc(tx.slice(0, 10)) +
                  "…</a>"
                : "-";
              return (
                "<tr><td>" +
                playerCell(w, r.displayName, ident, r.username) +
                "</td><td>" +
                esc(String(r.amountNim != null ? r.amountNim : "-")) +
                "</td><td class='adm-dim adm-nowrap'>" +
                admDate(r.time) +
                "</td><td class='adm-hide-sm'>" +
                txCell +
                "</td></tr>"
              );
            })
            .join("");
        }
        function recipientTableBody(list, withPayoutBtn) {
          return list
            .map(function (row) {
              var w = row.walletId != null ? String(row.walletId) : "";
              var jc = row.jobCount != null ? String(row.jobCount) : "0";
              var nim = row.amountNim != null ? String(row.amountNim) : "-";
              var actionCell = withPayoutBtn
                ? "<button type='button' class='adm-btn' data-manual-payout='" +
                  esc(w) +
                  "' data-manual-payout-nim='" +
                  esc(nim) +
                  "' data-manual-payout-jobs='" +
                  esc(jc) +
                  "' data-manual-payout-label='" +
                  esc(playerLabel(w, row.displayName)) +
                  "'>Pay out</button>"
                : "<span class='adm-dim'>Held</span>";
              return (
                "<tr><td>" +
                playerCell(w, row.displayName, "", row.username) +
                "</td><td class='adm-dim'>" +
                esc(jc) +
                "</td><td>" +
                esc(nim) +
                "</td><td style='text-align:right'>" +
                actionCell +
                "</td></tr>"
              );
            })
            .join("");
        }
        var sumThead =
          "<thead><tr><th>Player</th><th>Jobs</th><th>NIM</th><th></th></tr></thead>";
        function card(title, body) {
          return "<section class='adm-card'><h2>" + title + "</h2>" + body + "</section>";
        }
        function table(head, body) {
          return "<div class='admin-tablewrap'><table class='adm-table'>" + head + "<tbody>" + body + "</tbody></table></div>";
        }
        function note(text) {
          return "<div class='adm-row'><p class='adm-hint'>" + text + "</p></div>";
        }
        var held = quickPayoutTab === "held";
        function tab(id, label, n) {
          return "<button type='button' data-quick-payout-tab='" + id + "' aria-pressed='" + (held === (id === "held")) + "'>" + label + "<b>" + n + "</b></button>";
        }
        var queue = held
          ? byRecHeld.length
            ? table(sumThead, recipientTableBody(byRecHeld, false)) + note("Block rewards stay here until the mining restriction is lifted.")
            : "<p class='adm-empty'>Nothing held</p>"
          : byRec.length
            ? table(sumThead, recipientTableBody(byRec, true)) + note("Sends one transaction per player. Queued jobs go out by themselves after 8 hours.")
            : "<p class='adm-empty'>" + esc((allSent && msg) || "Nothing to pay out") + "</p>";
        var histBlock = hist.length ? card("Latest payouts", table(histThead, histTableBody())) : "";
        var mb = Array.isArray(p.manualBulkHistory) ? p.manualBulkHistory : [];
        var mbThead =
          "<thead><tr><th>Player</th><th>NIM</th><th>Sent</th><th class='adm-hide-sm'>Jobs</th><th class='adm-hide-sm'>State</th><th>Transaction</th><th class='adm-hide-sm'>Message</th></tr></thead>";
        var mbBody = mb.length
          ? mb
              .map(function (row) {
                var w = row.walletId != null ? String(row.walletId) : "";
                var nim = row.amountNim != null ? String(row.amountNim) : "-";
                var jc = row.jobsCleared != null ? String(row.jobsCleared) : "0";
                var st = row.state != null ? String(row.state) : "-";
                var tx = row.txHash != null ? String(row.txHash).trim() : "";
                var txLower = tx.toLowerCase();
                var txCell =
                  tx && /^[0-9a-f]{64}$/.test(txLower)
                    ? "<a class='ms-link-expl mono' href='https://nimiq.watch/#" +
                      esc(txLower) +
                      "' target='_blank' rel='noopener noreferrer'>Watch</a> · <a class='ms-link-expl mono' href='https://www.nimiqhub.com/tx/" +
                      esc(txLower) +
                      "' target='_blank' rel='noopener noreferrer'>Hub</a>"
                    : "-";
                var memoFull = row.txMessage != null ? String(row.txMessage) : "";
                var memoDisp = memoFull.length > 56 ? memoFull.slice(0, 54) + "…" : memoFull;
                return (
                  "<tr><td>" +
                  playerCell(w, row.displayName, "", row.username) +
                  "</td><td>" +
                  esc(nim) +
                  "</td><td class='adm-dim adm-nowrap'>" +
                  admDate(row.time) +
                  "</td><td class='adm-dim adm-hide-sm'>" +
                  esc(jc) +
                  "</td><td class='adm-dim adm-hide-sm'>" +
                  esc(st) +
                  "</td><td class='adm-nowrap'>" +
                  txCell +
                  "</td><td class='admin-payout-memo adm-hide-sm'><span title='" +
                  esc(memoFull) +
                  "'>" +
                  esc(memoDisp) +
                  "</span></td></tr>"
                );
              })
              .join("")
          : "";
        return (
          "<section id='admin-quick-payout' class='adm-card'><div class='adm-head'><h2>Quick payout</h2>" +
          "<div class='adm-seg'>" + tab("payable", "Payable", pendingN) + tab("held", "Held", heldN) + "</div></div>" + queue + "</section>" +
          (histBlock || mb.length
            ? histBlock + (mb.length ? card("Manual payouts", table(mbThead, mbBody)) : "")
            : "")
        );
      }
      var VISITS_PER_PAGE = 10;
      var visitsPage = 0;
      function adminRecentViewsTable(rows) {
        var list = rows || [];
        var from = visitsPage * VISITS_PER_PAGE;
        return "<section class='adm-card' id='visits'><h2>Latest visits</h2>" +
          (list.length
            ? "<table class='adm-table'><tbody>" + list.slice(from, from + VISITS_PER_PAGE).map(function (r) {
                var w = r.wallet ? String(r.wallet) : "";
                return "<tr><td>" + (w
                  ? playerCell(w, r.displayName, r.identicon, r.username)
                  : "<span class='adm-dim'>" + esc(adminPvAnonHint(r.anonReason)) + "</span>") +
                  "</td><td class='adm-dim adm-nowrap' style='text-align:right'>" + admDate(r.t) + "</td></tr>";
              }).join("") + "</tbody></table>" + admPager(visitsPage, Math.ceil(list.length / VISITS_PER_PAGE))
            : "<p class='adm-empty'>No visits yet</p>") + "</section>";
      }
      async function fetchWallets() {
        var r = await fetch("/api/analytics/authorized-wallets", {
          headers: { authorization: "Bearer " + token },
        });
        if (r.status === 401) throw new Error("Session expired. Please login again.");
        if (r.status === 403) throw new Error("NS_WALLET_ACCESS_DENIED");
        if (!r.ok) throw new Error("Request failed (" + r.status + ").");
        var j = await r.json();
        wallets = Array.isArray(j.wallets) ? j.wallets.slice() : [];
      }
      function render(msg, isErr) {
        panel.className = "";
        panel.innerHTML =
          (msg ? "<p class='admin-msg" + (isErr ? " admin-msg--err" : "") + "' role='status'>" + esc(msg) + "</p>" : "") +
          adminPayoutQueueSection(payoutAdmin) +
          "<div class='adm-cols'><div>" + adminAnalyticsViewsChart(pageViewsByDay) + adminRecentViewsTable(pageViewsRecent) + "</div>" +
          "<section class='adm-card'><h2>Who can see analytics</h2><div class='adm-body'><form class='adm-bar' id='addForm' style='margin:0'>" +
          "<input class='adm-input adm-input--grow' id='walletInput' placeholder='NQ… wallet' aria-label='Wallet to give access'/>" +
          "<button class='adm-btn' id='addBtn'>Add</button></form></div>" +
          wallets.map(function (w) {
            return "<div class='adm-row admin-wallet'>" + admIdentImg(w) + "<span class='mono'>" + esc(String(w)) + "</span>" +
              "<button type='button' class='adm-btn adm-btn--quiet' data-remove='" + esc(String(w)) + "'>Remove</button></div>";
          }).join("") + "</section></div>";
        admLoadIdenticons(panel);
        var input = document.getElementById("walletInput");
        var addBtn = document.getElementById("addBtn");
        if (input && addBtn) {
          document.getElementById("addForm").addEventListener("submit", async function (e) {
            e.preventDefault();
            var wallet = normalizeWallet(input.value);
            if (!/^NQ[0-9A-Z]{34}$/i.test(wallet.replace(/ /g, ""))) { admToast("Enter a full wallet address", true); return; }
            var addResp = await fetch("/api/analytics/authorized-wallets", {
              method: "POST",
              headers: {
                authorization: "Bearer " + token,
                "content-type": "application/json",
              },
              body: JSON.stringify({ wallet: wallet }),
            });
            if (!addResp.ok) {
              render("Failed to add wallet (" + addResp.status + ").", true);
              return;
            }
            var addJson = await addResp.json();
            wallets = Array.isArray(addJson.wallets) ? addJson.wallets.slice() : wallets;
            input.value = "";
            render("Wallet added.", false);
          });
        }
        panel.querySelectorAll("[data-remove]").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            var wallet = String(btn.getAttribute("data-remove") || "");
            if (!wallet) return;
            var delResp = await fetch("/api/analytics/authorized-wallets", {
              method: "DELETE",
              headers: {
                authorization: "Bearer " + token,
                "content-type": "application/json",
              },
              body: JSON.stringify({ wallet: wallet }),
            });
            if (!delResp.ok) {
              render("Failed to remove wallet (" + delResp.status + ").", true);
              return;
            }
            var delJson = await delResp.json();
            wallets = Array.isArray(delJson.wallets) ? delJson.wallets.slice() : wallets;
            render("Wallet removed.", false);
          });
        });
        document.getElementById("visits").addEventListener("click", function pageVisits(e) {
          var b = e.target.closest("[data-page]");
          if (!b) return;
          visitsPage = Number(b.dataset.page);
          this.outerHTML = adminRecentViewsTable(pageViewsRecent);
          document.getElementById("visits").addEventListener("click", pageVisits);
        });
        panel.querySelectorAll("[data-quick-payout-tab]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var next = String(btn.getAttribute("data-quick-payout-tab") || "payable");
            if (next !== "payable" && next !== "held") next = "payable";
            if (quickPayoutTab === next) return;
            quickPayoutTab = next;
            render("", false);
          });
        });
        panel.querySelectorAll("[data-manual-payout]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            var w = String(btn.getAttribute("data-manual-payout") || "");
            if (!w) return;
            var nim = String(btn.getAttribute("data-manual-payout-nim") || "-");
            var jc = String(btn.getAttribute("data-manual-payout-jobs") || "0");
            var label = String(btn.getAttribute("data-manual-payout-label") || "");
            openAdminManualPayoutModal(w, nim, jc, label, async function () {
              btn.disabled = true;
              try {
                var r = await fetch("/api/nim/manual-bulk-payout", {
                  method: "POST",
                  headers: {
                    authorization: "Bearer " + token,
                    "content-type": "application/json",
                  },
                  body: JSON.stringify({ recipient: w }),
                });
                var j = await r.json().catch(function () {
                  return {};
                });
                if (!r.ok) {
                  var errCode = String(j.error || "payout_failed");
                  if (errCode === "wallet_payout_race_retry") {
                    errCode = "Queue changed - wait a moment and try again.";
                  } else if (
                    errCode.indexOf("timeout") !== -1 ||
                    errCode.indexOf("Timeout") !== -1 ||
                    errCode.indexOf("aborted") !== -1
                  ) {
                    errCode =
                      "Payout timed out waiting for the sidecar. The send may still complete - refresh the queue in a minute.";
                  }
                  throw new Error(errCode);
                }
                await refreshPayoutAdmin();
                var hx = j.txHash ? String(j.txHash) : "";
                var n = Number(j.jobsCleared || 0);
                render(
                  "Payout sent" +
                    (hx ? ": " + hx.slice(0, 16) + "…" : "") +
                    " (" +
                    String(n) +
                    " job" +
                    (n === 1 ? "" : "s") +
                    ").",
                  false
                );
              } catch (e) {
                render(String((e && e.message) || e), true);
              } finally {
                btn.disabled = false;
              }
            });
          });
        });
      }
      var authStatus = await fetchAnalyticsAuthStatus(token);
      try {
        await Promise.all([
          fetchWallets(),
          (async function () {
            try {
              var pv = await fetch("/api/analytics/page-views?days=14&recent=150", {
                headers: { authorization: "Bearer " + token },
                cache: "no-store",
              });
              if (pv.ok) {
                var pvj = await pv.json();
                pageViewsByDay = Array.isArray(pvj.byDay) ? pvj.byDay.slice() : [];
                pageViewsRecent = Array.isArray(pvj.recent) ? pvj.recent.slice() : [];
              }
            } catch (e) {}
          })(),
          refreshPayoutAdmin(),
        ]);
        if (signed) await refreshAuthTopbar();
        render("", false);
      } catch (err) {
        var errMsg = String((err && err.message) || err);
        if (errMsg.indexOf("Session expired") !== -1) {
          if (signed) await refreshAuthTopbar();
          if (typeof window.__nsRefreshMainSiteNavFromSession === "function") {
            window.__nsRefreshMainSiteNavFromSession();
          }
          panel.innerHTML =
            "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
            "<div class='ms-auth-gate-msg'>Your session has expired. Use <strong>Sign in again</strong> above.</div>" +
            "</div>";
          return;
        }
        if (signed) await refreshAuthTopbar();
        if (typeof window.__nsRefreshMainSiteNavFromSession === "function") {
          window.__nsRefreshMainSiteNavFromSession();
        }
        if (errMsg === "NS_WALLET_ACCESS_DENIED") {
          if (docTitle) docTitle.hidden = true;
          panel.innerHTML =
            "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
            "<div class='ms-auth-gate-msg'>" +
            esc("Access denied for this wallet.") +
            "</div></div>";
          return;
        }
        panel.innerHTML =
          "<div class='ms-auth-gate'>" +
          "<div class='ms-auth-gate-msg err'>" +
          esc(errMsg) +
          "</div></div>";
      }
    }
    window.__nsMainSiteLoginClick = function () {
      void runWalletLogin();
    };
    load();
  </script>
</body>
</html>`;
}
