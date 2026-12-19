import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/pricing` - phone-first USD price per Rarity, live NIM rate. */
export function adminPricingPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"/>
  <title>Pricing - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    #prRoot.ms-panel { max-width: 34rem; padding-bottom: 6.5rem; }
    .pr-card { border: 1px solid #263348; border-radius: 14px; background: #0f1622; padding: 1rem; margin-bottom: 0.9rem; }
    .pr-rate { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
    .pr-rate__value { font-size: 1.35rem; font-weight: 700; color: #eef4ff; }
    .pr-rate__meta { font-size: 0.78rem; color: #8ea0ba; margin-top: 0.2rem; }
    .pr-rate__meta.is-warn { color: #fbbf24; }
    .pr-btn {
      appearance: none; border: 1px solid #334155; background: #1e293b; color: #e2e8f0;
      border-radius: 10px; padding: 0.6rem 0.9rem; font: inherit; font-size: 0.9rem; cursor: pointer;
      min-height: 44px;
    }
    .pr-btn:disabled { opacity: 0.55; }
    .pr-toggle { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .pr-toggle strong { display: block; color: #e2e8f0; font-size: 1rem; }
    .pr-toggle span { display: block; color: #8ea0ba; font-size: 0.8rem; margin-top: 0.2rem; }
    .pr-switch { position: relative; width: 58px; height: 34px; flex-shrink: 0; }
    .pr-switch input { opacity: 0; width: 0; height: 0; position: absolute; }
    .pr-switch i {
      position: absolute; inset: 0; border-radius: 999px; background: #334155; transition: background 0.15s;
    }
    .pr-switch i::after {
      content: ""; position: absolute; left: 4px; top: 4px; width: 26px; height: 26px; border-radius: 50%;
      background: #e2e8f0; transition: transform 0.15s;
    }
    .pr-switch input:checked + i { background: var(--ms-accent); }
    .pr-switch input:checked + i::after { transform: translateX(24px); }
    .pr-tier { display: grid; grid-template-columns: 1fr auto; gap: 0.35rem 0.75rem; align-items: center; padding: 0.85rem 0; border-top: 1px solid #1c2838; }
    .pr-tier:first-of-type { border-top: 0; padding-top: 0.2rem; }
    .pr-tier__name { display: flex; align-items: center; gap: 0.5rem; font-weight: 700; color: #e2e8f0; font-size: 1rem; }
    .pr-tier__name i { width: 12px; height: 12px; border-radius: 50%; display: inline-block; }
    .pr-tier__count { font-weight: 400; color: #7b8da8; font-size: 0.78rem; }
    .pr-usd { display: flex; align-items: center; background: #0a1018; border: 1px solid #263348; border-radius: 10px; padding: 0 0.6rem; }
    .pr-usd:focus-within { border-color: var(--ms-accent); }
    .pr-usd b { color: #8ea0ba; font-weight: 600; font-size: 1.1rem; }
    .pr-usd input {
      width: 5.2rem; background: transparent; border: 0; outline: 0; color: #eef4ff;
      font: inherit; font-size: 1.25rem; font-weight: 700; padding: 0.55rem 0.3rem; text-align: right;
    }
    .pr-tier__nim { grid-column: 1 / -1; font-size: 0.86rem; color: #a9b8cc; }
    .pr-tier__nim strong { color: #f6ae2d; }
    .pr-tier__nim em { font-style: normal; color: #7b8da8; }
    .pr-note { font-size: 0.78rem; color: #7b8da8; line-height: 1.45; }
    .pr-savebar {
      position: fixed; left: 0; right: 0; bottom: 0; padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
      background: rgba(8, 12, 20, 0.94); border-top: 1px solid #1c2838; backdrop-filter: blur(6px);
    }
    .pr-savebar__inner { max-width: 34rem; margin: 0 auto; display: flex; align-items: center; gap: 0.75rem; }
    .pr-savebar__status { flex: 1; font-size: 0.82rem; color: #8ea0ba; }
    .pr-savebar__status.is-ok { color: #86efac; }
    .pr-savebar__status.is-err { color: #fca5a5; }
    .pr-save { background: var(--ms-accent); border-color: var(--ms-accent-hover-border); color: #eef6ff; font-weight: 700; min-width: 7rem; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("pricing")}
  <main class="ms-panel" id="prRoot">
    <h1 class="ms-panel__title">Shop pricing</h1>
    <p class="ms-panel__lead">Set a USD price per rarity. Shop prices follow the live NIM rate.</p>

    <section class="pr-card pr-rate">
      <div>
        <div class="pr-rate__value" id="prRate">-</div>
        <div class="pr-rate__meta" id="prRateMeta">Loading...</div>
      </div>
      <button type="button" class="pr-btn" id="prRefresh">Refresh</button>
    </section>

    <section class="pr-card">
      <label class="pr-toggle">
        <div><strong>Price by USD</strong><span id="prToggleHint">Off: items use the NIM price set in Cosmetics.</span></div>
        <span class="pr-switch"><input type="checkbox" id="prEnabled"/><i></i></span>
      </label>
    </section>

    <section class="pr-card" id="prTiers"></section>

    <p class="pr-note" id="prNote">Prices round to two significant figures (for example 396 → 400 NIM) so they don't change with every small move. The daily deal takes its discount off this price. A checkout already open keeps the price it was quoted.</p>
  </main>

  <div class="pr-savebar">
    <div class="pr-savebar__inner">
      <div class="pr-savebar__status" id="prStatus"></div>
      <button type="button" class="pr-btn pr-save" id="prSave" disabled>Save</button>
    </div>
  </div>

  <script>
  (function () {
    var AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];
    var RARITY = {
      common: { label: "Common", color: "#94a3b8" },
      rare: { label: "Rare", color: "#38bdf8" },
      epic: { label: "Epic", color: "#a78bfa" },
      legendary: { label: "Legendary", color: "#f6ae2d" }
    };
    var MIN = 0.01, MAX = 100;
    var state = null;
    var dirty = false;

    function readAuthToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
      for (var i = 0; i < AUTH_KEYS.length; i++) {
        var t = sessionStorage.getItem(AUTH_KEYS[i]);
        if (t) return t;
      }
      return "";
    }
    async function api(path, opts) {
      var t = readAuthToken();
      if (!t) { var e0 = new Error("not_signed_in"); e0.status = 401; throw e0; }
      var r = await fetch(path, Object.assign({
        headers: { authorization: "Bearer " + t, "content-type": "application/json" }
      }, opts || {}));
      var j = {};
      try { j = await r.json(); } catch (e) {}
      if (!r.ok) {
        var err = new Error((j && j.error) || r.statusText || "request_failed");
        err.status = r.status;
        throw err;
      }
      return j;
    }

    var $ = function (id) { return document.getElementById(id); };
    function status(text, kind) {
      var el = $("prStatus");
      el.textContent = text || "";
      el.className = "pr-savebar__status" + (kind ? " is-" + kind : "");
    }
    function setDirty(v) {
      dirty = v;
      $("prSave").disabled = !v;
      if (v) status("Unsaved changes");
    }

    /** Same rounding as the server: two significant figures. */
    function usdToNim(usd, rate) {
      var nim = usd / rate;
      if (!isFinite(nim) || nim <= 0) return 0;
      var step = Math.pow(10, Math.floor(Math.log10(nim)) - 1);
      var tidy = Math.round(nim / step) * step;
      return Math.max(0.00001, Math.round(tidy * 100000) / 100000);
    }
    function fmtNim(n) {
      return n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 5 : n < 100 ? 2 : 0 }) + " NIM";
    }
    function fmtUsdRate(n) {
      return "$" + n.toPrecision(3).replace(/(\\.\\d*?)0+$/, "$1").replace(/\\.$/, "");
    }
    function ago(ms) {
      var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
      if (s < 60) return "just now";
      var m = Math.round(s / 60);
      if (m < 60) return m + " min ago";
      var h = Math.round(m / 60);
      if (h < 48) return h + " h ago";
      return Math.round(h / 24) + " days ago";
    }

    function renderRate() {
      var r = state.rate;
      var meta = $("prRateMeta");
      if (!r) {
        $("prRate").textContent = "No NIM rate yet";
        meta.textContent = "Shop uses the NIM prices from Cosmetics until a rate loads." + (state.rateError ? " (" + state.rateError + ")" : "");
        meta.className = "pr-rate__meta is-warn";
        return;
      }
      $("prRate").textContent = "1 NIM = " + fmtUsdRate(r.usd);
      var stale = Date.now() - r.atMs > 60 * 60 * 1000;
      var src = r.source === "override" ? "fixed by NIM_USD_RATE_OVERRIDE" : "CoinGecko, " + ago(r.atMs);
      meta.textContent = src + (state.rateError ? " · last refresh failed" : "") + (stale && r.source !== "override" ? " · stale" : "");
      meta.className = "pr-rate__meta" + (stale || state.rateError ? " is-warn" : "");
    }

    function renderTierNim(rarity) {
      var input = $("prUsd-" + rarity);
      var out = $("prNim-" + rarity);
      var usd = Number(input.value);
      var on = $("prEnabled").checked;
      if (!(usd >= MIN && usd <= MAX)) {
        out.innerHTML = "<em>Enter $" + MIN + " to $" + MAX + "</em>";
        return;
      }
      if (!state.rate) { out.innerHTML = "<em>NIM price shows once a rate loads</em>"; return; }
      var nim = usdToNim(usd, state.rate.usd);
      var deal = Math.max(0.00001, Math.floor(Math.round(nim * 100000) * (100 - state.dealPct) / 100) / 100000);
      out.innerHTML = (on ? "" : "<em>When on: </em>") + "<strong>" + fmtNim(nim) + "</strong>" +
        " <em>· daily deal " + fmtNim(deal) + "</em>";
    }

    function renderTiers() {
      var box = $("prTiers");
      box.replaceChildren();
      state.tiers.forEach(function (t) {
        var meta = RARITY[t.rarity] || { label: t.rarity, color: "#94a3b8" };
        var row = document.createElement("div");
        row.className = "pr-tier";
        row.innerHTML =
          "<div class='pr-tier__name'><i style='background:" + meta.color + "'></i>" + meta.label +
          " <span class='pr-tier__count'>" + t.publishedItems + " in shop</span></div>" +
          "<label class='pr-usd'><b>$</b><input id='prUsd-" + t.rarity + "' type='number' inputmode='decimal' step='0.01' min='" + MIN + "' max='" + MAX + "' aria-label='" + meta.label + " price in USD'/></label>" +
          "<div class='pr-tier__nim' id='prNim-" + t.rarity + "'></div>";
        box.appendChild(row);
        var input = row.querySelector("input");
        input.value = t.usd.toFixed(2);
        input.addEventListener("input", function () { renderTierNim(t.rarity); setDirty(true); });
        renderTierNim(t.rarity);
      });
    }

    function renderToggle() {
      $("prEnabled").checked = !!state.settings.enabled;
      $("prToggleHint").textContent = state.settings.enabled
        ? "On: shop prices follow the NIM rate."
        : "Off: items use the NIM price set in Cosmetics.";
    }

    function render(j) {
      state = j;
      renderRate();
      renderToggle();
      renderTiers();
      setDirty(false);
      var s = state.settings;
      status(s.updatedAt ? "Saved " + ago(Date.parse(s.updatedAt)) : "Using launch prices");
    }

    function showGate(msg) {
      var root = $("prRoot");
      root.innerHTML = "<div class='ms-auth-gate ms-auth-gate--standalone'><div class='ms-auth-gate-msg'></div>" +
        "<p class='ms-auth-gate-hint'><a href='/admin'>Sign in via Admin</a></p></div>";
      root.querySelector(".ms-auth-gate-msg").textContent = msg;
      document.querySelector(".pr-savebar").hidden = true;
    }
    function handleErr(e) {
      if (e && (e.status === 401 || e.message === "not_signed_in")) return showGate("You must be signed in.");
      if (e && e.status === 403) return showGate("System admin only.");
      status(String((e && e.message) || e), "err");
    }

    $("prEnabled").addEventListener("change", function () {
      state.tiers.forEach(function (t) { renderTierNim(t.rarity); });
      setDirty(true);
    });

    $("prSave").addEventListener("click", async function () {
      var usdByRarity = {};
      for (var i = 0; i < state.tiers.length; i++) {
        var r = state.tiers[i].rarity;
        var v = Number($("prUsd-" + r).value);
        if (!(v >= MIN && v <= MAX)) { status((RARITY[r] || {}).label + ": enter $" + MIN + " to $" + MAX, "err"); return; }
        usdByRarity[r] = v;
      }
      $("prSave").disabled = true;
      status("Saving...");
      try {
        var j = await api("/api/admin/cosmetics/pricing", {
          method: "PUT",
          body: JSON.stringify({ enabled: $("prEnabled").checked, usdByRarity: usdByRarity })
        });
        render(j);
        status("Saved. Shop prices updated.", "ok");
      } catch (e) {
        $("prSave").disabled = false;
        handleErr(e);
      }
    });

    $("prRefresh").addEventListener("click", async function () {
      var btn = $("prRefresh");
      btn.disabled = true;
      try {
        var j = await api("/api/admin/cosmetics/pricing/refresh-rate", { method: "POST" });
        state.rate = j.rate;
        state.rateError = j.rateError;
        renderRate();
        state.tiers.forEach(function (t) { renderTierNim(t.rarity); });
      } catch (e) {
        handleErr(e);
      } finally {
        btn.disabled = false;
      }
    });

    window.addEventListener("beforeunload", function (ev) {
      if (dirty) { ev.preventDefault(); ev.returnValue = ""; }
    });

    api("/api/admin/cosmetics/pricing").then(render).catch(handleErr);
  })();
  </script>
</body>
</html>`;
}
