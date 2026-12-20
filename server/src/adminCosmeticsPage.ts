import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/**
 * HTML shell for `/admin/cosmetics`: the whole catalog as a filterable card grid with bulk
 * publish / archive, plus an edit drawer (fields, publish, archive, grant, changelog) and
 * create-draft. Visual preview lives in The Shaper itself (every Shaper item is on a mannequin
 * there, drafts included), so this page links there instead of rendering its own.
 */
export function adminCosmeticsPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Cosmetics - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    #cxRoot.ms-panel { max-width: 82rem; }
    .cx-btn {
      appearance: none; border: 1px solid #334155; background: #1e293b; color: #e2e8f0;
      border-radius: 6px; padding: 0.38rem 0.65rem; font: inherit; font-size: 0.8rem; cursor: pointer;
    }
    .cx-btn:disabled { opacity: 0.45; cursor: default; }
    .cx-btn--accent { background: var(--ms-accent); border-color: var(--ms-accent-hover-border); color: #eef6ff; }
    .cx-btn--danger { background: #3f1f1f; border-color: #7f2d2d; color: #fecaca; }
    .cx-msg { font-size: 0.8rem; color: #86efac; margin: 0.45rem 0; }
    .cx-err { font-size: 0.8rem; color: #fca5a5; margin: 0.45rem 0; }

    .cx-banner {
      display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center; justify-content: space-between;
      border: 1px solid #3b4f2a; background: #14210f; border-radius: 10px; padding: 0.7rem 0.85rem; margin: 0.6rem 0 0.8rem;
    }
    .cx-banner strong { color: #d9f99d; }
    .cx-banner span { color: #a3b18a; font-size: 0.82rem; }
    .cx-hint { font-size: 0.8rem; color: #8ea0b8; margin: 0.2rem 0 0.7rem; }
    .cx-hint code { color: #cbd5e1; }

    .cx-toolbar {
      display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin-bottom: 0.55rem;
    }
    .cx-chip {
      appearance: none; border: 1px solid #334155; background: #111a27; color: #cbd5e1;
      border-radius: 999px; padding: 0.28rem 0.7rem; font: inherit; font-size: 0.78rem; cursor: pointer;
    }
    .cx-chip.is-on { border-color: var(--ms-accent); background: #16263f; color: #eef6ff; }
    .cx-chip b { font-weight: 600; color: #94a3b8; margin-left: 0.25rem; }
    .cx-toolbar select, .cx-toolbar input {
      background: #0a1018; color: #d8e2f0; border: 1px solid #263348; border-radius: 6px;
      padding: 0.32rem 0.5rem; font: inherit; font-size: 0.8rem;
    }
    .cx-toolbar input { min-width: 12rem; }

    .cx-bulk {
      position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center;
      background: #0b1320ee; backdrop-filter: blur(6px); border: 1px solid #263348; border-radius: 10px;
      padding: 0.5rem 0.65rem; margin-bottom: 0.8rem;
    }
    .cx-bulk__count { font-size: 0.82rem; color: #cbd5e1; margin-right: auto; }

    .cx-group { margin-bottom: 1.1rem; }
    .cx-group h2 { font-size: 0.95rem; color: #c8d4e4; margin: 0 0 0.5rem; font-weight: 600; }
    .cx-group h2 small { color: #7b8da8; font-weight: 400; margin-left: 0.4rem; }
    .cx-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(15.5rem, 1fr)); gap: 0.6rem; }
    .cx-card {
      position: relative; display: flex; flex-direction: column; gap: 0.3rem;
      border: 1px solid #263348; border-left: 4px solid #475569; border-radius: 10px;
      background: #0f1622; padding: 0.6rem 0.7rem 0.6rem 0.65rem; cursor: pointer;
    }
    .cx-card:hover { border-color: #3b4b63; }
    .cx-card.is-selected { background: #13213a; border-color: var(--ms-accent); }
    .cx-card--common { border-left-color: #94a3b8; }
    .cx-card--rare { border-left-color: #38bdf8; }
    .cx-card--epic { border-left-color: #c084fc; }
    .cx-card--legendary { border-left-color: #fbbf24; }
    .cx-card__top { display: flex; gap: 0.5rem; align-items: flex-start; }
    .cx-card__top input { margin-top: 0.2rem; width: 1rem; height: 1rem; flex-shrink: 0; }
    .cx-card__name { font-weight: 600; color: #e8eef7; font-size: 0.9rem; line-height: 1.25; }
    .cx-card__meta { font-size: 0.74rem; color: #8ea0b8; }
    .cx-card__desc {
      font-size: 0.76rem; color: #a7b5c8; line-height: 1.35;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .cx-card__foot { display: flex; align-items: center; gap: 0.4rem; margin-top: auto; padding-top: 0.2rem; }
    .cx-card__price { font-size: 0.8rem; color: #e2e8f0; margin-right: auto; }
    .cx-card__price s { color: #64748b; margin-right: 0.25rem; }
    .cx-badge { font-size: 0.68rem; padding: 0.12rem 0.4rem; border-radius: 4px; background: #1e293b; color: #94a3b8; text-transform: capitalize; }
    .cx-badge--draft { background: #3a2f12; color: #fcd34d; }
    .cx-badge--published { background: #14532d; color: #86efac; }
    .cx-badge--archived { background: #3f1f1f; color: #fca5a5; }
    .cx-empty { color: #7b8da8; font-size: 0.85rem; padding: 1rem 0; }

    .cx-drawer-bg { position: fixed; inset: 0; background: #0008; z-index: 20; }
    .cx-drawer {
      position: fixed; top: 0; right: 0; bottom: 0; width: min(28rem, 100vw); z-index: 21;
      background: #0d141f; border-left: 1px solid #263348; overflow: auto; padding: 1rem 1rem 2rem;
    }
    .cx-drawer h2 { margin: 0 0 0.2rem; font-size: 1.05rem; color: #e8eef7; }
    .cx-drawer__sub { font-size: 0.76rem; color: #8ea0b8; margin-bottom: 0.8rem; word-break: break-all; }
    .cx-drawer__close { position: absolute; top: 0.7rem; right: 0.8rem; }
    .cx-field { margin-bottom: 0.6rem; }
    .cx-field label { display: block; font-size: 0.76rem; color: #94a3b8; margin-bottom: 0.2rem; }
    .cx-field input, .cx-field select, .cx-field textarea {
      width: 100%; box-sizing: border-box; background: #0a1018; color: #d8e2f0;
      border: 1px solid #263348; border-radius: 6px; padding: 0.4rem 0.5rem; font: inherit; font-size: 0.82rem;
    }
    .cx-row { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.4rem 0 0.8rem; }
    .cx-section { border-top: 1px solid #1c2838; padding-top: 0.7rem; margin-top: 0.7rem; }
    .cx-section h3 { font-size: 0.82rem; color: #c8d4e4; margin: 0 0 0.45rem; }
    .cx-log { font-size: 0.72rem; color: #9fb0c7; max-height: 12rem; overflow: auto; padding-left: 1rem; }
    .cx-log li { margin-bottom: 0.3rem; }
    details.cx-create { border: 1px solid #263348; border-radius: 10px; background: #0f1622; padding: 0.6rem 0.8rem; margin-top: 1rem; }
    details.cx-create summary { cursor: pointer; color: #c8d4e4; font-size: 0.88rem; }
    .cx-create__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr)); gap: 0 0.8rem; margin-top: 0.7rem; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("cosmetics")}
  <main class="ms-panel" id="cxRoot">
    <h1 class="ms-panel__title">Cosmetic catalog</h1>
    <p class="cx-hint">To see an item, go to The Shaper (room code <code>SPACER</code>): every Shaper item stands on a mannequin there, drafts included, and you can try it on. Only <strong>published</strong> items appear on the racks and in Hexley's shop.</p>
    <div id="cxErr" class="cx-err" hidden></div>
    <div id="cxMsg" class="cx-msg" hidden></div>
    <div id="cxApp" hidden>
      <div class="cx-banner" id="cxDraftBanner" hidden>
        <div><strong id="cxDraftBannerTitle"></strong><br/><span id="cxDraftBannerSub"></span></div>
        <button type="button" class="cx-btn cx-btn--accent" id="cxPublishAllDrafts"></button>
      </div>

      <div class="cx-toolbar" id="cxStatusChips"></div>
      <div class="cx-toolbar">
        <select id="cxFilterCollection" aria-label="Collection"></select>
        <select id="cxFilterSlot" aria-label="Slot"></select>
        <select id="cxFilterRarity" aria-label="Rarity">
          <option value="">All rarities</option>
          <option value="common">Common</option>
          <option value="rare">Rare</option>
          <option value="epic">Epic</option>
          <option value="legendary">Legendary</option>
        </select>
        <input id="cxSearch" type="search" placeholder="Search name or SKU"/>
      </div>

      <div class="cx-bulk">
        <span class="cx-bulk__count" id="cxBulkCount">0 selected</span>
        <button type="button" class="cx-btn" id="cxSelectShown">Select all shown</button>
        <button type="button" class="cx-btn" id="cxSelectNone">Clear</button>
        <button type="button" class="cx-btn cx-btn--accent" id="cxBulkPublish" disabled>Publish</button>
        <button type="button" class="cx-btn cx-btn--danger" id="cxBulkArchive" disabled>Archive</button>
      </div>

      <div id="cxGroups"></div>

      <details class="cx-create">
        <summary>Create a draft entry</summary>
        <div class="cx-create__grid">
          <div class="cx-field"><label>Cosmetic SKU (can't change later)</label><input id="cxNewSku" placeholder="aura-blue-v1"/></div>
          <div class="cx-field"><label>Preset</label><select id="cxNewPreset"></select></div>
          <div class="cx-field"><label>Display name</label><input id="cxNewName"/></div>
          <div class="cx-field"><label>Collection</label><input id="cxNewCollection" placeholder="Starter"/></div>
          <div class="cx-field"><label>Sort order</label><input id="cxNewSort" type="number" value="0"/></div>
          <div class="cx-field"><label>Price (NIM)</label><input id="cxNewPrice" type="number" min="0" step="0.00001" value="1"/></div>
        </div>
        <div class="cx-field"><label>Description</label><textarea id="cxNewDesc" rows="2"></textarea></div>
        <button type="button" class="cx-btn cx-btn--accent" id="cxCreateBtn">Create draft</button>
      </details>
    </div>
  </main>

  <div class="cx-drawer-bg" id="cxDrawerBg" hidden></div>
  <aside class="cx-drawer" id="cxDrawer" hidden aria-label="Edit entry">
    <button type="button" class="cx-btn cx-drawer__close" id="cxDrawerClose">Close</button>
    <h2 id="cxEditTitle">Edit entry</h2>
    <div class="cx-drawer__sub" id="cxEditSub"></div>
    <input type="hidden" id="cxEditSku"/>
    <input type="hidden" id="cxEditSlot"/>
    <div class="cx-row">
      <button type="button" class="cx-btn cx-btn--accent" id="cxPublishBtn">Publish</button>
      <button type="button" class="cx-btn cx-btn--danger" id="cxArchiveBtn">Archive</button>
    </div>
    <div class="cx-field"><label>Display name</label><input id="cxEditName"/></div>
    <div class="cx-field"><label>Description</label><textarea id="cxEditDesc" rows="3"></textarea></div>
    <div class="cx-field"><label>Collection</label><input id="cxEditCollection"/></div>
    <div class="cx-field"><label>Sort order</label><input id="cxEditSort" type="number"/></div>
    <div class="cx-field"><label>Catalog price (NIM)</label><input id="cxEditPrice" type="number" min="0" step="0.00001"/></div>
    <p class="cx-hint" id="cxEditPriceHint"></p>
    <div id="cxDeployFields" hidden>
      <div class="cx-field"><label>Cooldown (sec)</label><input id="cxEditCooldown" type="number"/></div>
      <div class="cx-field"><label>Duration (sec)</label><input id="cxEditDuration" type="number"/></div>
      <div class="cx-field"><label>Room cap</label><input id="cxEditRoomCap" type="number"/></div>
      <div class="cx-field"><label>Deploy range (tiles)</label><input id="cxEditRange" type="number"/></div>
    </div>
    <button type="button" class="cx-btn cx-btn--accent" id="cxSaveBtn">Save changes</button>
    <div class="cx-section">
      <h3>Grant to a wallet</h3>
      <div class="cx-field"><input id="cxGrantWallet" placeholder="NQ…"/></div>
      <button type="button" class="cx-btn" id="cxGrantBtn">Grant entitlement</button>
    </div>
    <div class="cx-section">
      <h3>Changelog</h3>
      <ul class="cx-log" id="cxChangelog"></ul>
    </div>
  </aside>

  <script>
  (function () {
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
      return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    }
    function authGateHtml(msg) {
      return (
        "<div class='ms-auth-gate ms-auth-gate--standalone'>" +
        "<div class='ms-auth-gate-msg'>" + esc(msg || "You must be signed in.") + "</div>" +
        "<p class='ms-auth-gate-hint'><a href='/admin'>Sign in via Admin</a></p>" +
        "</div>"
      );
    }
    async function api(path, opts) {
      var t = readAuthToken();
      if (!t) throw new Error("not_signed_in");
      var r = await fetch(path, Object.assign({
        headers: { authorization: "Bearer " + t, "content-type": "application/json" },
        cache: "no-store",
      }, opts || {}));
      var j = null;
      try { j = await r.json(); } catch (e) { j = {}; }
      if (!r.ok) {
        var err = new Error((j && j.error) || r.statusText || "request_failed");
        err.status = r.status;
        throw err;
      }
      return j;
    }
    var $ = function (id) { return document.getElementById(id); };
    var errEl = $("cxErr");
    var msgEl = $("cxMsg");
    function showErr(e) {
      errEl.hidden = false;
      errEl.textContent = "Error: " + String((e && e.message) || e);
      msgEl.hidden = true;
    }
    function showMsg(t) {
      msgEl.hidden = false;
      msgEl.textContent = t;
      errEl.hidden = true;
    }
    function showAuthGate(msg) {
      $("cxApp").hidden = true;
      errEl.hidden = true;
      msgEl.hidden = true;
      var gate = document.createElement("div");
      gate.innerHTML = authGateHtml(msg);
      $("cxRoot").appendChild(gate.firstChild);
    }

    function nimFromLuna(luna) {
      var n = Number(BigInt(luna)) / 100000;
      return String(Math.round(n * 100000) / 100000);
    }
    function nimLabel(luna) {
      return (Number(BigInt(luna)) / 100000).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " NIM";
    }
    function lunaFromNim(nim) {
      var parts = String(nim).split(".");
      var whole = BigInt(parts[0] || "0");
      var frac = 0n;
      if (parts[1]) frac = BigInt((parts[1] + "00000").slice(0, 5));
      return (whole * 100000n + frac).toString();
    }

    var presets = [];
    var catalog = [];
    var pricing = null;
    var selected = new Set();
    var filter = { status: "", collection: "", slot: "", rarity: "", q: "" };
    var SHAPER = "The Shaper";
    var SLOT_LABEL = { aura: "Aura", trail: "Trail", nameplate: "Nameplate", chatBubble: "Chat bubble", deployable: "Usable" };
    function slotLabel(s) { return SLOT_LABEL[s] || s; }
    function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ""; }

    /** What the shop charges (USD pricing by Rarity when on and a rate is known, else the catalog price). */
    function shopPriceLuna(e) {
      if (!pricing || !pricing.settings || !pricing.settings.enabled || !e.rarity || BigInt(e.priceLuna) === 0n) return null;
      var tier = (pricing.tiers || []).find(function (t) { return t.rarity === e.rarity; });
      return tier && tier.nimLuna ? { luna: tier.nimLuna, usd: tier.usd } : null;
    }
    function priceHtml(e) {
      if (BigInt(e.priceLuna) === 0n) return "Free";
      var shop = shopPriceLuna(e);
      if (shop) return "$" + shop.usd.toFixed(2) + " &middot; " + esc(nimLabel(shop.luna));
      return esc(nimLabel(e.priceLuna));
    }

    function visible() {
      var q = filter.q.trim().toLowerCase();
      return catalog.filter(function (e) {
        if (filter.status && e.status !== filter.status) return false;
        if (filter.collection && e.collection !== filter.collection) return false;
        if (filter.slot && e.slot !== filter.slot) return false;
        if (filter.rarity && e.rarity !== filter.rarity) return false;
        if (q && (e.displayName + " " + e.cosmeticSku).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
    }

    function renderBanner() {
      var drafts = catalog.filter(function (e) { return e.status === "draft" && e.collection === SHAPER; });
      var banner = $("cxDraftBanner");
      banner.hidden = drafts.length === 0;
      if (!drafts.length) return;
      $("cxDraftBannerTitle").textContent = drafts.length + " Shaper item" + (drafts.length === 1 ? " is" : "s are") + " still in draft";
      $("cxDraftBannerSub").textContent = "Drafts are on the mannequins but not on the racks or in Hexley's shop, so nobody can buy them.";
      $("cxPublishAllDrafts").textContent = "Publish all " + drafts.length;
      $("cxPublishAllDrafts").onclick = function () {
        bulk("publish", drafts.map(function (e) { return e.cosmeticSku; }));
      };
    }

    function renderChips() {
      var counts = { "": catalog.length, draft: 0, published: 0, archived: 0 };
      catalog.forEach(function (e) { counts[e.status] = (counts[e.status] || 0) + 1; });
      var box = $("cxStatusChips");
      box.replaceChildren();
      [["", "All"], ["draft", "Draft"], ["published", "Published"], ["archived", "Archived"]].forEach(function (pair) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "cx-chip" + (filter.status === pair[0] ? " is-on" : "");
        b.innerHTML = esc(pair[1]) + "<b>" + (counts[pair[0]] || 0) + "</b>";
        b.onclick = function () { filter.status = pair[0]; renderAll(); };
        box.appendChild(b);
      });
    }

    function fillSelect(el, label, values, fmt) {
      var cur = el.value;
      el.replaceChildren();
      var all = document.createElement("option");
      all.value = "";
      all.textContent = label;
      el.appendChild(all);
      values.forEach(function (v) {
        var o = document.createElement("option");
        o.value = v;
        o.textContent = fmt ? fmt(v) : v;
        el.appendChild(o);
      });
      el.value = values.indexOf(cur) >= 0 ? cur : "";
    }
    function renderFilters() {
      var cols = Array.from(new Set(catalog.map(function (e) { return e.collection; }))).sort();
      var slots = Array.from(new Set(catalog.map(function (e) { return e.slot; }))).sort();
      fillSelect($("cxFilterCollection"), "All collections", cols);
      fillSelect($("cxFilterSlot"), "All slots", slots, slotLabel);
    }

    function card(e) {
      var el = document.createElement("div");
      el.className = "cx-card" + (e.rarity ? " cx-card--" + e.rarity : "") + (selected.has(e.cosmeticSku) ? " is-selected" : "");
      el.innerHTML =
        "<div class='cx-card__top'><input type='checkbox' aria-label='Select'" + (selected.has(e.cosmeticSku) ? " checked" : "") + "/>" +
        "<div><div class='cx-card__name'>" + esc(e.displayName) + "</div>" +
        "<div class='cx-card__meta'>" + esc(slotLabel(e.slot)) + (e.rarity ? " &middot; " + esc(cap(e.rarity)) : "") + "</div></div></div>" +
        (e.description ? "<div class='cx-card__desc'>" + esc(e.description) + "</div>" : "") +
        "<div class='cx-card__foot'><span class='cx-card__price'>" + priceHtml(e) + "</span>" +
        "<span class='cx-badge cx-badge--" + esc(e.status) + "'>" + esc(e.status) + "</span></div>";
      var cb = el.querySelector("input");
      cb.onclick = function (ev) {
        ev.stopPropagation();
        if (cb.checked) selected.add(e.cosmeticSku); else selected.delete(e.cosmeticSku);
        el.classList.toggle("is-selected", cb.checked);
        renderBulk();
      };
      el.onclick = function () { openEdit(e.cosmeticSku); };
      return el;
    }

    function renderGroups() {
      var list = visible();
      var box = $("cxGroups");
      box.replaceChildren();
      if (!list.length) {
        box.innerHTML = "<p class='cx-empty'>Nothing matches these filters.</p>";
        return;
      }
      var groups = {};
      list.forEach(function (e) { (groups[e.collection] = groups[e.collection] || []).push(e); });
      Object.keys(groups).sort(function (a, b) {
        if (a === SHAPER) return -1;
        if (b === SHAPER) return 1;
        return a.localeCompare(b);
      }).forEach(function (name) {
        var items = groups[name].slice().sort(function (a, b) {
          return a.slot.localeCompare(b.slot) || a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName);
        });
        var sec = document.createElement("section");
        sec.className = "cx-group";
        sec.innerHTML = "<h2>" + esc(name) + "<small>" + items.length + " item" + (items.length === 1 ? "" : "s") + "</small></h2>";
        var grid = document.createElement("div");
        grid.className = "cx-cards";
        items.forEach(function (e) { grid.appendChild(card(e)); });
        sec.appendChild(grid);
        box.appendChild(sec);
      });
    }

    function selectedEntries() {
      return catalog.filter(function (e) { return selected.has(e.cosmeticSku); });
    }
    function renderBulk() {
      var sel = selectedEntries();
      var canPublish = sel.filter(function (e) { return e.status === "draft"; }).length;
      var canArchive = sel.filter(function (e) { return e.status === "published"; }).length;
      $("cxBulkCount").textContent = sel.length + " selected";
      $("cxBulkPublish").disabled = canPublish === 0;
      $("cxBulkPublish").textContent = canPublish ? "Publish " + canPublish + " draft" + (canPublish === 1 ? "" : "s") : "Publish";
      $("cxBulkArchive").disabled = canArchive === 0;
      $("cxBulkArchive").textContent = canArchive ? "Archive " + canArchive : "Archive";
    }

    function renderAll() {
      renderBanner();
      renderChips();
      renderGroups();
      renderBulk();
    }

    async function bulk(action, skus) {
      if (!skus.length) return;
      var verb = action === "publish" ? "Publish" : "Archive";
      var what = action === "publish"
        ? "They go on sale (racks and Hexley's shop) straight away."
        : "They stop selling. Owners keep them.";
      if (!confirm(verb + " " + skus.length + " item" + (skus.length === 1 ? "" : "s") + "? " + what)) return;
      try {
        var r = await api("/api/admin/cosmetics/catalog/bulk", {
          method: "POST",
          body: JSON.stringify({ action: action, skus: skus }),
        });
        selected.clear();
        await loadCatalog();
        showMsg((action === "publish" ? "Published " : "Archived ") + r.done.length +
          (r.skipped.length ? ", skipped " + r.skipped.length + " (wrong status)" : "") + ".");
      } catch (e) { showErr(e); }
    }

    $("cxSelectShown").onclick = function () {
      visible().forEach(function (e) { selected.add(e.cosmeticSku); });
      renderGroups();
      renderBulk();
    };
    $("cxSelectNone").onclick = function () {
      selected.clear();
      renderGroups();
      renderBulk();
    };
    $("cxBulkPublish").onclick = function () {
      bulk("publish", selectedEntries().filter(function (e) { return e.status === "draft"; }).map(function (e) { return e.cosmeticSku; }));
    };
    $("cxBulkArchive").onclick = function () {
      bulk("archive", selectedEntries().filter(function (e) { return e.status === "published"; }).map(function (e) { return e.cosmeticSku; }));
    };
    $("cxFilterCollection").onchange = function () { filter.collection = this.value; renderAll(); };
    $("cxFilterSlot").onchange = function () { filter.slot = this.value; renderAll(); };
    $("cxFilterRarity").onchange = function () { filter.rarity = this.value; renderAll(); };
    $("cxSearch").oninput = function () { filter.q = this.value; renderGroups(); };

    async function loadPresets() {
      var j = await api("/api/admin/cosmetics/presets");
      presets = j.presets || [];
      var sel = $("cxNewPreset");
      sel.replaceChildren.apply(sel, presets.map(function (p) {
        var o = document.createElement("option");
        o.value = p.presetId;
        o.textContent = p.label + " (" + slotLabel(p.slot) + ")";
        return o;
      }));
    }
    async function loadPricing() {
      try { pricing = await api("/api/admin/cosmetics/pricing"); } catch (e) { pricing = null; }
    }
    async function loadCatalog() {
      var j = await api("/api/admin/cosmetics/catalog");
      catalog = j.entries || [];
      var known = new Set(catalog.map(function (e) { return e.cosmeticSku; }));
      selected.forEach(function (s) { if (!known.has(s)) selected.delete(s); });
      renderFilters();
      renderAll();
    }

    function openDrawer(open) {
      $("cxDrawer").hidden = !open;
      $("cxDrawerBg").hidden = !open;
    }
    $("cxDrawerClose").onclick = function () { openDrawer(false); };
    $("cxDrawerBg").onclick = function () { openDrawer(false); };
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") openDrawer(false); });

    async function openEdit(sku) {
      try {
        var j = await api("/api/admin/cosmetics/catalog/" + encodeURIComponent(sku));
        var e = j.entry;
        $("cxEditSku").value = e.cosmeticSku;
        $("cxEditSlot").value = e.slot;
        $("cxEditTitle").textContent = e.displayName;
        $("cxEditSub").textContent = slotLabel(e.slot) + (e.rarity ? " · " + cap(e.rarity) : "") + " · " + e.status + " · " + e.cosmeticSku + " · preset " + e.presetId;
        $("cxEditName").value = e.displayName;
        $("cxEditDesc").value = e.description;
        $("cxEditCollection").value = e.collection;
        $("cxEditSort").value = e.sortOrder;
        $("cxEditPrice").value = nimFromLuna(e.priceLuna);
        var shop = shopPriceLuna(e);
        $("cxEditPriceHint").textContent = shop
          ? "USD pricing is on, so the shop charges $" + shop.usd.toFixed(2) + " (" + nimLabel(shop.luna) + ") for " + cap(e.rarity) + " items. Change that at /admin/pricing."
          : "";
        var deploy = e.slot === "deployable";
        $("cxDeployFields").hidden = !deploy;
        if (deploy) {
          $("cxEditCooldown").value = e.cooldownSec != null ? e.cooldownSec : "";
          $("cxEditDuration").value = e.durationSec != null ? e.durationSec : "";
          $("cxEditRoomCap").value = e.roomCap != null ? e.roomCap : "";
          $("cxEditRange").value = e.deployRange != null ? e.deployRange : "";
        }
        $("cxPublishBtn").hidden = e.status !== "draft";
        $("cxArchiveBtn").hidden = e.status !== "published";
        var log = $("cxChangelog");
        log.replaceChildren.apply(log, (j.changelog || []).map(function (r) {
          var li = document.createElement("li");
          li.textContent = r.at + " · " + r.action + " · " + String(r.actorWallet).slice(0, 8) + "…";
          return li;
        }));
        openDrawer(true);
      } catch (err) { showErr(err); }
    }

    $("cxCreateBtn").onclick = async function () {
      try {
        await api("/api/admin/cosmetics/catalog", {
          method: "POST",
          body: JSON.stringify({
            cosmeticSku: $("cxNewSku").value,
            presetId: $("cxNewPreset").value,
            displayName: $("cxNewName").value,
            description: $("cxNewDesc").value,
            collection: $("cxNewCollection").value,
            sortOrder: Number($("cxNewSort").value) || 0,
            priceLuna: lunaFromNim($("cxNewPrice").value),
          }),
        });
        showMsg("Draft created.");
        await loadCatalog();
      } catch (e) { showErr(e); }
    };

    $("cxSaveBtn").onclick = async function () {
      var sku = $("cxEditSku").value;
      var body = {
        displayName: $("cxEditName").value,
        description: $("cxEditDesc").value,
        collection: $("cxEditCollection").value,
        sortOrder: Number($("cxEditSort").value) || 0,
        priceLuna: lunaFromNim($("cxEditPrice").value),
      };
      if ($("cxEditSlot").value === "deployable") {
        body.cooldownSec = Number($("cxEditCooldown").value) || null;
        body.durationSec = Number($("cxEditDuration").value) || null;
        body.roomCap = Number($("cxEditRoomCap").value) || null;
        body.deployRange = Number($("cxEditRange").value) || null;
      }
      try {
        await api("/api/admin/cosmetics/catalog/" + encodeURIComponent(sku), { method: "PUT", body: JSON.stringify(body) });
        showMsg("Saved.");
        await loadCatalog();
        await openEdit(sku);
      } catch (e) { showErr(e); }
    };

    async function singleAction(action) {
      var sku = $("cxEditSku").value;
      try {
        await api("/api/admin/cosmetics/catalog/" + encodeURIComponent(sku) + "/" + action, { method: "POST", body: "{}" });
        showMsg(action === "publish" ? "Published." : "Archived.");
        await loadCatalog();
        await openEdit(sku);
      } catch (e) { showErr(e); }
    }
    $("cxPublishBtn").onclick = function () { singleAction("publish"); };
    $("cxArchiveBtn").onclick = function () {
      if (confirm("Archive this item? It stops selling; owners keep it.")) singleAction("archive");
    };

    $("cxGrantBtn").onclick = async function () {
      var sku = $("cxEditSku").value;
      try {
        await api("/api/admin/cosmetics/catalog/" + encodeURIComponent(sku) + "/grant", {
          method: "POST",
          body: JSON.stringify({ wallet: $("cxGrantWallet").value }),
        });
        showMsg("Granted.");
        await openEdit(sku);
      } catch (e) { showErr(e); }
    };

    async function load() {
      if (!readAuthToken()) {
        showAuthGate("Sign in with your admin wallet to manage cosmetics.");
        return;
      }
      try {
        await Promise.all([loadPresets(), loadPricing()]);
        await loadCatalog();
        $("cxApp").hidden = false;
      } catch (e) {
        if (e && e.message === "not_signed_in") {
          showAuthGate("Sign in with your admin wallet to manage cosmetics.");
          return;
        }
        if (e && e.status === 403) {
          showAuthGate("This wallet is not authorized for cosmetic admin.");
          return;
        }
        showErr(e);
      }
    }
    load();
  })();
  </script>
</body>
</html>`;
}
