import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/land` - who can enter, prices, what is sold in each room, and late payments. */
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
    .ms-panel.land { max-width: 64rem; margin-bottom: 1rem; font-size: 0.86rem; line-height: 1.5; }
    .land h2 { font-size: 1rem; margin: 0 0 0.6rem; color: var(--ms-text-heading); }
    .land h3 { font-size: 0.88rem; margin: 1.3rem 0 0.5rem; color: var(--ms-text-heading); }
    .land a { color: var(--ms-link); }
    .hint { font-size: 0.8rem; color: #8b9cb3; margin: 0 0 0.8rem; }
    [hidden] { display: none !important; }
    #status { position: fixed; left: 50%; bottom: 1.2rem; transform: translateX(-50%); max-width: 90vw; padding: 0.6rem 1rem; border-radius: 8px; background: #14532d; color: #ecfdf3; font-size: 0.86rem; z-index: 20; }
    #status.bad { background: #7f1d1d; color: #fff1f1; }
    .err { color: #f87171; font-size: 0.82rem; }
    .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0 0 0.6rem; }
    .row > span { color: #b8c5d9; }
    .land input[type=text], .land input[type=number], .land select { background: #0b111b; color: #e6edf3; border: 1px solid #2a394f; border-radius: 6px; padding: 0.4rem 0.55rem; font: inherit; min-width: 0; }
    .land input[type=number] { width: 7rem; }
    .land input.short { width: 4.5rem; }
    .land input[data-name] { width: 16rem; max-width: 100%; }
    .land button { background: var(--ms-accent); color: #eef6ff; border: 1px solid var(--ms-accent-hover-border); border-radius: 6px; padding: 0.4rem 0.75rem; cursor: pointer; font: inherit; }
    .land button.quiet { background: transparent; border-color: #2a394f; color: #c8d4e4; }
    .land button:disabled { opacity: 0.5; cursor: default; }
    .land :focus-visible { outline: 2px solid var(--ms-link); outline-offset: 2px; }
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0 1rem; }
    .land .tabs button { background: transparent; border-color: #2a394f; color: #c8d4e4; text-align: left; }
    .land .tabs button[aria-pressed=true] { background: var(--ms-accent); border-color: var(--ms-accent-hover-border); color: #fff; }
    .tabs small { display: block; opacity: 0.8; }
    .stats { display: flex; flex-wrap: wrap; gap: 0.5rem 1.6rem; margin: 0 0 0.4rem; }
    .stats b { display: block; font-size: 1.05rem; color: #e6edf3; }
    .stats span { color: #8b9cb3; font-size: 0.78rem; }
    .map { display: block; width: 100%; height: 22rem; background: #0b111b; border: 1px solid #263348; border-radius: 10px; }
    .map .plot { cursor: pointer; }
    .map rect { shape-rendering: crispEdges; vector-effect: non-scaling-stroke; stroke-width: 2; }
    .map .plot--on rect { stroke: #fff; }
    .scroll { overflow: auto; max-height: 26rem; }
    .land table { width: 100%; border-collapse: collapse; }
    .land th { text-align: left; font-size: 0.74rem; color: #8b9cb3; font-weight: 600; padding: 0.3rem 0.5rem; white-space: nowrap; }
    .land td { padding: 0.35rem 0.5rem; border-top: 1px solid #1f2a3b; }
    .land td.n, .land th.n { text-align: right; font-variant-numeric: tabular-nums; }
    tr.on td { background: rgba(90, 160, 255, 0.12); }
    .dot { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 3px; margin-right: 0.4rem; }
    .late { margin: 0 0 0.8rem; padding: 0.85rem 1rem; border: 1px solid #263348; border-radius: 10px; background: #0f1622; line-height: 1.6; }
    .late--picked { border-color: #E9B213; }
    .late--done { opacity: 0.6; }
    .late b { font-size: 1rem; }
    .late .mono { overflow-wrap: anywhere; font-size: 0.78rem; color: #b8c5d9; }
    .late button { margin-top: 0.5rem; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("land")}
  <h1 class="ms-doc-title">Land</h1>
  <section id="general" class="ms-panel land">Loading…</section>
  <section id="rooms" class="ms-panel land" hidden></section>
  <section id="late" class="ms-panel land" hidden></section>
  <div id="status" role="status" hidden></div>
  <script>
    var query = new URLSearchParams(location.search);
    var pickedOrder = query.get("order");
    var pickedRoom = query.get("room");
    var token = "";
    var data = null;
    var general = document.getElementById("general");
    var roomsEl = document.getElementById("rooms");
    var lateEl = document.getElementById("late");
    var LUNA = 100000;
    var MODES = [["off", "Off: closed to everyone"], ["admin", "Admin only: for testing, players don't see it"], ["on", "On: open to everyone"]];

    function readAuthToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
      return sessionStorage.getItem("nspace_analytics_auth_token") || sessionStorage.getItem("nspace_pending_payouts_token") || "";
    }
    function esc(s) {
      return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    function num(n) { return Number(n).toLocaleString("en-US"); }
    function nim(luna) { return (Number(luna) / LUNA).toLocaleString("en-US", { maximumFractionDigits: 5 }) + " NIM"; }
    function when(ms) { return new Date(ms).toLocaleString(); }
    function day(ms) { return ms ? new Date(ms).toLocaleDateString() : ""; }
    function player(address, name) { return "<a href='/admin/user/" + encodeURIComponent(address) + "'>" + esc(name) + "</a>"; }
    function currentRoom() { return data.rooms.find(function (r) { return r.id === pickedRoom; }) || data.rooms[0]; }
    var sayTimer = 0;
    function say(text, bad) {
      var el = document.getElementById("status");
      el.className = bad ? "bad" : "";
      el.textContent = text;
      el.hidden = false;
      clearTimeout(sayTimer);
      sayTimer = setTimeout(function () { el.hidden = true; }, bad ? 9000 : 3500);
    }

    async function api(path, body) {
      var r = await fetch(path, {
        method: body ? "PUT" : "GET",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(r.status === 403 ? "Server admin wallet only." : String(j.error || "Failed (" + r.status + ")."));
      return j;
    }

    // ---- prices: the same form for the default and for one room

    function pricingHtml(p) {
      function input(key, value, min, max, label, cls) {
        return "<input type='number' data-price='" + key + "' value='" + value + "' min='" + min + "' max='" + max + "' step='" + (key === "price" ? "any" : "1") + "' class='" + (cls || "") + "' aria-label='" + label + "'/>";
      }
      return "<div class='row'>" + input("price", p.priceLuna / LUNA, 0.00001, 1000000, "NIM per tile") + "<span>NIM per tile</span></div>" +
        "<div class='row'>" + input("maxTiles", p.maxTiles, 0, 1000000, "Most tiles per player") + "<span>most tiles one player can own in a room (0 = no limit)</span></div>" +
        "<div class='row'><label><input type='checkbox' data-price='on'" + (p.discountOn ? " checked" : "") + "/> Lower the price while nobody buys</label></div>" +
        "<div class='row' data-discount" + (p.discountOn ? "" : " hidden") + "><span>Every</span>" + input("days", p.everyDays, 1, 365, "Days without a sale", "short") +
        "<span>days without a sale, take off</span>" + input("step", p.stepPercent, 1, 90, "Percent off per step", "short") +
        "<span>%, at most</span>" + input("max", p.maxPercent, 1, 90, "Largest discount in percent", "short") + "<span>%. A sale brings back the full price.</span></div>";
    }
    function pricingFrom(form) {
      function el(key) { return form.querySelector("[data-price='" + key + "']"); }
      return {
        priceLuna: Math.round(Number(el("price").value) * LUNA),
        maxTiles: Number(el("maxTiles").value),
        discountOn: el("on").checked,
        everyDays: Number(el("days").value),
        stepPercent: Number(el("step").value),
        maxPercent: Number(el("max").value),
      };
    }
    function bindDiscount(form) {
      var on = form.querySelector("[data-price='on']");
      on.addEventListener("change", function () { form.querySelector("[data-discount]").hidden = !on.checked; });
    }

    // ---- who can enter, and the default price

    function renderGeneral() {
      var mode = data.mode === "public" ? "on" : data.mode;
      var follow = data.rooms.filter(function (r) { return r.pricing.usesDefault; }).length;
      general.innerHTML =
        "<h2>Who can enter</h2><div class='row'><select id='mode' aria-label='Who can enter'>" +
        MODES.map(function (m) { return "<option value='" + m[0] + "'" + (m[0] === mode ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") +
        "</select></div><p class='hint'>Counts for every room with land, at once. Admins who buy while testing pay real NIM.</p>" +
        "<h3>Default price</h3><p class='hint'>For every room without a price of its own (" + follow + " of " + data.rooms.length + " now).</p>" +
        "<form id='defaults' novalidate>" + pricingHtml(data.defaults) + "<button type='submit'>Save default</button></form>";
      var form = document.getElementById("defaults");
      bindDiscount(form);
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
          await api("/api/admin/land/defaults", pricingFrom(form));
          await refresh(true);
          say("Default price saved.");
        } catch (err) { say(err.message, true); }
      });
      var select = document.getElementById("mode");
      select.addEventListener("change", async function () {
        var ask = select.value === "on" ? "Open land to all players?" : "Players in rooms with land are moved out at once. Land they own stays theirs. Continue?";
        if (!(mode !== "on" && select.value === "admin") && !confirm(ask)) { select.value = mode; return; }
        try {
          await api("/api/admin/settings", { landMode: select.value });
          await refresh(true);
          say("Saved.");
        } catch (err) { select.value = mode; say(err.message, true); }
      });
    }

    // ---- one room

    function mapHtml(room) {
      var p = room.plaza;
      var all = [p].concat.apply([p], room.zones.map(function (z) { return z.parts; }));
      var x0 = Math.min.apply(null, all.map(function (r) { return r.minX; })) - 4;
      var z0 = Math.min.apply(null, all.map(function (r) { return r.minZ; })) - 4;
      var x1 = Math.max.apply(null, all.map(function (r) { return r.maxX; })) + 5;
      var z1 = Math.max.apply(null, all.map(function (r) { return r.maxZ; })) + 5;
      function rect(r, fill) {
        return "<rect x='" + r.minX + "' y='" + r.minZ + "' width='" + (r.maxX - r.minX + 1) + "' height='" + (r.maxZ - r.minZ + 1) + "' fill='" + fill + "'/>";
      }
      return "<svg class='map' viewBox='" + [x0, z0, x1 - x0, z1 - z0].join(" ") + "' role='img' aria-label='Map of the land in " + esc(room.name) + "'>" +
        "<g fill-opacity='0.9'>" + rect(p, "#3b475c") + "</g>" +
        room.zones.map(function (z) {
          return "<g class='plot' data-zone='" + z.id + "'><title>" + esc((z.name || z.ownerName + "'s space") + ", " + num(z.tiles) + " tiles") + "</title>" +
            z.parts.map(function (r) { return rect(r, "hsl(" + z.hue + " 60% 55%)"); }).join("") + "</g>";
        }).join("") + "</svg>";
    }

    function renderRoom() {
      roomsEl.hidden = false;
      var room = currentRoom();
      var add = data.addable.length
        ? "<h3>Sell land around another room</h3><div class='row'><select id='add' aria-label='Official room'>" +
          data.addable.map(function (r) { return "<option value='" + esc(r.id) + "'>" + esc(r.name) + "</option>"; }).join("") +
          "</select><button type='button' class='quiet' id='add-go'>Sell land there</button></div>"
        : "";
      var addHint = "<p class='hint'>New rooms: in the game, Rooms, Create a room, Official room, Sell land around it.</p>";
      if (!room) {
        roomsEl.innerHTML = "<h2>Rooms</h2><p>" + (data.mode === "off" ? "No rooms with land yet. Set who can enter to Admin only or On first." : "No rooms with land yet.") + "</p>" +
          (data.mode === "off" ? "" : add + addHint);
      } else {
        pickedRoom = room.id;
        var p = room.pricing;
        var tiles = room.zones.reduce(function (n, z) { return n + z.tiles; }, 0);
        var owners = new Set(room.zones.map(function (z) { return z.owner; })).size;
        var now = "Players pay " + nim(p.nowLuna) + " per tile now";
        if (p.discountOn) now += " (" + (p.nowPercentOff ? p.nowPercentOff + "% off, " : "") + p.waitedDays + (p.waitedDays === 1 ? " day" : " days") + " without a sale)";
        roomsEl.innerHTML =
          "<h2>Rooms</h2><div class='tabs'>" + data.rooms.map(function (r) {
            return "<button type='button' data-room='" + esc(r.id) + "' aria-pressed='" + (r.id === room.id) + "'>" + esc(r.name) + "<small>" + nim(r.pricing.nowLuna) + " per tile" + (r.selling ? "" : ", not selling") + "</small></button>";
          }).join("") + "</div>" +
          "<div class='stats'>" + [[num(room.zones.length), "spaces"], [num(owners), "owners"], [num(tiles), "tiles sold"], [nim(room.sales.luna), "paid in " + num(room.sales.count) + (room.sales.count === 1 ? " sale" : " sales")], [num(room.online), "here now"]].map(function (s) {
            return "<div><b>" + s[0] + "</b><span>" + s[1] + "</span></div>";
          }).join("") + "</div>" +
          "<form id='room-form' novalidate><h3>Room</h3>" +
          "<div class='row'><input type='text' data-room-name maxlength='48' value='" + esc(room.name) + "' aria-label='Room name'/><span>name players see</span></div>" +
          "<div class='row'><label><input type='checkbox' data-public" + (room.isPublic ? " checked" : "") + "/> Listed in the Rooms menu</label></div>" +
          (room.canStop ? "<div class='row'><label><input type='checkbox' data-selling" + (room.selling ? " checked" : "") + "/> Selling land</label></div>" : "") +
          "<h3>Price</h3><p class='hint'>" + esc(now) + ". A new price counts at once; orders already open keep theirs.</p>" +
          "<div class='row'><label><input type='radio' name='own' value='0'" + (p.usesDefault ? " checked" : "") + "/> Use the default (" + nim(data.defaults.priceLuna) + ")</label>" +
          "<label><input type='radio' name='own' value='1'" + (p.usesDefault ? "" : " checked") + "/> Its own price</label></div>" +
          "<div id='own-price'" + (p.usesDefault ? " hidden" : "") + ">" + pricingHtml(p) + "</div>" +
          "<button type='submit'>Save room</button></form>" +
          "<h3>Sold land</h3>" + mapHtml(room) +
          (room.zones.length
            ? "<div class='scroll'><table><thead><tr><th>Space</th><th>Owner</th><th class='n'>Tiles</th><th class='n'>Live rooms</th><th>Since</th><th></th></tr></thead><tbody>" +
              room.zones.map(function (z) {
                return "<tr data-row='" + z.id + "'><td><span class='dot' style='background:hsl(" + z.hue + " 60% 55%)'></span><input type='text' data-name maxlength='24' value='" + esc(z.name) + "' placeholder='" + esc(z.ownerName) + "&#39;s space' aria-label='Name of the space'/></td>" +
                  "<td>" + player(z.owner, z.ownerName) + "</td><td class='n'>" + num(z.tiles) + "</td><td class='n'>" + z.liveRooms + "</td><td>" + esc(day(z.since)) + "</td>" +
                  "<td><button type='button' class='quiet' data-rename='" + z.id + "'>Rename</button></td></tr>";
              }).join("") + "</tbody></table></div>"
            : "<p>Nothing sold here yet.</p>") +
          (room.sales.latest.length
            ? "<h3>Latest sales</h3><div class='scroll'><table><thead><tr><th>When</th><th>Player</th><th class='n'>Tiles</th><th class='n'>Paid</th></tr></thead><tbody>" +
              room.sales.latest.map(function (o) {
                return "<tr><td>" + esc(when(o.at)) + "</td><td>" + player(o.owner, o.ownerName) + "</td><td class='n'>" + num(o.tiles) + "</td><td class='n'>" + nim(o.amountLuna) + "</td></tr>";
              }).join("") + "</tbody></table></div>"
            : "") + add + addHint;
        bindRoom(room);
      }
      var go = document.getElementById("add-go");
      if (go) go.addEventListener("click", async function () {
        var id = document.getElementById("add").value;
        if (!confirm("Sell land around this room? Players inside are moved to the Hub. While land is Admin only or Off, players can't enter it.")) return;
        try {
          await api("/api/admin/rooms/" + encodeURIComponent(id), { landSales: true });
          pickedRoom = id;
          await refresh(false);
          say("This room sells land now.");
        } catch (err) { say(err.message, true); }
      });
    }

    function bindRoom(room) {
      var form = document.getElementById("room-form");
      var own = document.getElementById("own-price");
      bindDiscount(own);
      form.querySelectorAll("[name=own]").forEach(function (r) {
        r.addEventListener("change", function () { own.hidden = form.elements.own.value !== "1"; });
      });
      roomsEl.querySelectorAll("[data-room]").forEach(function (b) {
        b.addEventListener("click", function () { pickedRoom = b.dataset.room; renderRoom(); });
      });
      form.addEventListener("submit", async function (e) {
        e.preventDefault();
        var patch = {};
        var name = form.querySelector("[data-room-name]").value.trim();
        if (name !== room.name) patch.displayName = name;
        var listed = form.querySelector("[data-public]").checked;
        if (listed !== room.isPublic) patch.isPublic = listed;
        var selling = form.querySelector("[data-selling]");
        if (selling && selling.checked !== room.selling) patch.landSales = selling.checked;
        if (form.elements.own.value === "1") {
          var next = pricingFrom(own);
          if (room.pricing.usesDefault || Object.keys(next).some(function (k) { return next[k] !== room.pricing[k]; })) patch.landPricing = next;
        } else if (!room.pricing.usesDefault) patch.landPricing = { useDefault: true };
        if (!Object.keys(patch).length) return say("Nothing changed.");
        if (patch.landSales === false && !confirm("Stop selling land here? Land already sold stays with its owners. If none was sold, players inside are moved to the Hub and the room goes back to normal.")) return;
        try {
          await api("/api/admin/rooms/" + encodeURIComponent(room.id), patch);
          await refresh(false);
          say("Room saved.");
        } catch (err) { say(err.message, true); }
      });
      function pick(id, scroll) {
        roomsEl.querySelectorAll("[data-row]").forEach(function (tr) {
          var on = tr.dataset.row === id;
          tr.classList.toggle("on", on);
          if (on && scroll) tr.scrollIntoView({ block: "nearest" });
        });
        roomsEl.querySelectorAll(".plot").forEach(function (g) { g.classList.toggle("plot--on", g.dataset.zone === id); });
      }
      roomsEl.querySelectorAll(".plot").forEach(function (g) { g.addEventListener("click", function () { pick(g.dataset.zone, true); }); });
      roomsEl.querySelectorAll("[data-row]").forEach(function (tr) {
        tr.addEventListener("click", function () { pick(tr.dataset.row); });
        tr.addEventListener("focusin", function () { pick(tr.dataset.row); });
        var input = tr.querySelector("[data-name]");
        async function rename() {
          try {
            await api("/api/admin/land/" + encodeURIComponent(room.id) + "/zones/" + tr.dataset.row, { name: input.value });
            await refresh(false);
            say("Space renamed.");
          } catch (err) { say(err.message, true); }
        }
        tr.querySelector("[data-rename]").addEventListener("click", rename);
        input.addEventListener("keydown", function (e) { if (e.key === "Enter") rename(); });
      });
    }

    /** After saving a room the general section is left alone, so nothing typed there is lost. */
    async function refresh(all) {
      data = await api("/api/admin/land");
      if (all) renderGeneral();
      renderRoom();
    }

    // ---- late payments

    function orderHtml(o) {
      return "<div class='late" + (o.id === pickedOrder ? " late--picked" : "") + (o.refundedAt ? " late--done" : "") + "' id='o-" + esc(o.id) + "'>" +
        "<b>" + nim(o.amountLuna) + "</b> for " + num(o.tiles) + " tiles in " + esc(o.roomName) + ", ordered " + esc(when(o.createdAt)) + "<br/>" +
        "Refund to " + player(o.owner, o.ownerName) + "<br/>" +
        "<span class='mono'>" + esc(o.owner) + "</span>" +
        (o.txHash ? "<br/><span class='mono'>Paid in tx " + esc(o.txHash) + "</span>" : "") + "<br/>" +
        (o.refundedAt ? "Marked refunded " + esc(when(o.refundedAt)) : "<button type='button' data-done='" + esc(o.id) + "'>Mark as refunded</button>") +
        "</div>";
    }
    async function loadLate() {
      var orders = (await api("/api/admin/land/late")).orders;
      lateEl.hidden = false;
      lateEl.innerHTML = "<h2>Late payments</h2>" +
        "<p class='hint'>These players paid after their reservation ran out and someone else had bought the land. Send the NIM back from your wallet, then mark it here. Marking sends nothing by itself.</p>" +
        (orders.length ? orders.map(orderHtml).join("") : "<p>No late payments.</p>");
      var el = pickedOrder && document.getElementById("o-" + pickedOrder);
      if (el) el.scrollIntoView({ block: "center" });
      lateEl.querySelectorAll("[data-done]").forEach(function (b) {
        b.addEventListener("click", async function () {
          if (!confirm("Have you sent the NIM back? This only marks it as done.")) return;
          b.disabled = true;
          var pr = await fetch("/api/admin/land/late/" + encodeURIComponent(b.dataset.done) + "/refunded", {
            method: "POST",
            headers: { authorization: "Bearer " + token },
          }).catch(function () { return null; });
          if (pr && pr.ok) return loadLate();
          b.disabled = false;
          alert("That did not work. Try again.");
        });
      });
    }

    async function start() {
      token = readAuthToken();
      if (!token) {
        general.innerHTML = "<p class='err'>Not signed in.</p><p class='hint'>Open <a href='/admin'>Admin</a>, sign in, then return here.</p>";
        return;
      }
      try {
        await refresh(true);
        await loadLate();
      } catch (e) {
        general.innerHTML = "<p class='err'>" + esc(e.message || "Network error.") + "</p>";
      }
    }
    void start();
  </script>
</body>
</html>`;
}
