import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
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
    ${adminUiCss()}
    .land { padding: 0 0.9rem 0.9rem; font-size: 0.86rem; }
    .land > h2, .land .adm-cols h2 { margin: 0; padding: 0.7rem 0 0.4rem; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #8b9cb3; }
    .land h3 { margin: 1.1rem 0 0.5rem; font-size: 0.86rem; color: var(--ms-text-heading); }
    .land a { color: var(--ms-link); }
    .hint { margin: 0 0 0.7rem; font-size: 0.78rem; font-weight: 400; color: #8b9cb3; }
    .row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0 0 0.6rem; }
    .row > span { font-weight: 400; color: #b8c5d9; }
    .land input[type=checkbox]:not(.adm-switch), .land input[type=radio] { accent-color: var(--ms-accent); }
    .land input.short { width: 4.5rem; }
    .land input[data-name] { width: 16rem; max-width: 100%; }
    .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0 1rem; }
    .tabs button { text-align: left; }
    .tabs button[aria-pressed=true] { background: var(--ms-accent); border-color: var(--ms-accent-hover-border); color: #fff; }
    .tabs small { display: block; font-weight: 400; opacity: 0.8; }
    .map { display: block; width: 100%; height: 17rem; background: #0b111b; border: 1px solid #263348; border-radius: 10px; }
    .map .plot { cursor: pointer; }
    .map rect { shape-rendering: crispEdges; vector-effect: non-scaling-stroke; stroke-width: 2; }
    .map .plot--on rect { stroke: #fff; }
    .scroll { overflow: auto; max-height: 26rem; border: 1px solid #1e293a; border-radius: 10px; }
    .land td.n, .land th.n { text-align: right; font-variant-numeric: tabular-nums; }
    tr.on td { background: rgba(90, 160, 255, 0.12); }
    .dot { display: inline-block; width: 0.7rem; height: 0.7rem; border-radius: 3px; margin-right: 0.4rem; }
    .late { margin: 0 0 0.8rem; padding: 0.85rem 1rem; border: 1px solid #263348; border-radius: 10px; background: #0f1622; line-height: 1.6; }
    .late--picked { border-color: #E9B213; }
    .late--done { opacity: 0.6; }
    .late b { font-size: 1rem; }
    .late .mono { overflow-wrap: anywhere; font-size: 0.78rem; color: #b8c5d9; }
    .late .adm-btn { margin-top: 0.5rem; }
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("land")}
  <h1 class="ms-doc-title">Land</h1>
  <section id="general" class="adm-card land">Loading…</section>
  <section id="gold" class="adm-card land" hidden></section>
  <section id="rooms" class="adm-card land" hidden></section>
  <section id="late" class="adm-card land" hidden></section>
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
    var MODES = [["off", "Off"], ["admin", "Admins"], ["on", "Everyone"]];

    ${adminUiClientJs()}
    function num(n) { return Number(n).toLocaleString("en-US"); }
    function nim(luna) { return (Number(luna) / LUNA).toLocaleString("en-US", { maximumFractionDigits: 5 }) + " NIM"; }
    function when(ms) { return new Date(ms).toLocaleString(); }
    function day(ms) { return ms ? new Date(ms).toLocaleDateString() : ""; }
    function player(address, name) { return "<a href='/admin/user/" + encodeURIComponent(address) + "'>" + esc(name) + "</a>"; }
    function currentRoom() { return data.rooms.find(function (r) { return r.id === pickedRoom; }) || data.rooms[0]; }
    var say = admToast;

    async function api(path, body) {
      var r = await fetch(path, {
        method: body ? "PUT" : "GET",
        headers: { authorization: "Bearer " + token, "content-type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
        cache: "no-store",
      });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw Object.assign(new Error(String(j.error || "Failed (" + r.status + ").")), { status: r.status });
      return j;
    }

    // ---- prices: the same form for the default and for one room

    function pricingHtml(p) {
      function input(key, value, min, max, label, cls) {
        return "<input type='number' data-price='" + key + "' value='" + value + "' min='" + min + "' max='" + max + "' step='" + (key === "price" ? "any" : "1") + "' class='adm-input " + (cls || "") + "' aria-label='" + label + "'/>";
      }
      return "<div class='row'>" + input("price", p.priceLuna / LUNA, 0.00001, 1000000, "NIM per tile") + "<span>NIM per tile</span></div>" +
        "<div class='row'>" + input("maxTiles", p.maxTiles, 0, 1000000, "Most tiles per player") + "<span>tiles at most per player and room (0 = no limit)</span></div>" +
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
        "<div class='adm-cols'><div><h2>Who can enter</h2><div class='row'><div class='adm-seg' role='radiogroup' aria-label='Who can enter'>" +
        MODES.map(function (m) { return "<label><input type='radio' name='mode' value='" + m[0] + "'" + (m[0] === mode ? " checked" : "") + "/><span>" + m[1] + "</span></label>"; }).join("") +
        "</div></div><p class='hint'>All rooms with land. Admins also pay real NIM.</p></div>" +
        "<div><h2>Default price</h2><p class='hint'>Used by " + follow + " of " + data.rooms.length + (data.rooms.length === 1 ? " room" : " rooms") + "</p>" +
        "<form id='defaults' novalidate>" + pricingHtml(data.defaults) + "<button type='submit' class='adm-btn'>Save default</button></form></div></div>";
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
      general.querySelectorAll("[name=mode]").forEach(function (radio) {
        radio.addEventListener("change", async function () {
          function back() { general.querySelector("[name=mode][value=" + mode + "]").checked = true; }
          var next = radio.value;
          var ask = next === "on" ? "Open land to all players?" : "Players in rooms with land are moved out at once. Land they own stays theirs. Continue?";
          if (!(mode !== "on" && next === "admin") && !confirm(ask)) { back(); return; }
          try {
            await api("/api/admin/settings", { landMode: next });
            await refresh(true);
            say("Saved.");
          } catch (err) { back(); say(err.message, true); }
        });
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
        ? "<h3>Sell land around another room</h3><div class='row'><select class='adm-input' id='add' aria-label='Official room'>" +
          data.addable.map(function (r) { return "<option value='" + esc(r.id) + "'>" + esc(r.name) + "</option>"; }).join("") +
          "</select><button type='button' class='adm-btn adm-btn--quiet' id='add-go'>Sell land there</button></div>"
        : "";
      var addHint = "<p class='hint'>New land rooms are made in the game: Rooms, Create a room, Official room.</p>";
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
            return "<button type='button' class='adm-btn adm-btn--quiet' data-room='" + esc(r.id) + "' aria-pressed='" + (r.id === room.id) + "'>" + esc(r.name) + "<small>" + nim(r.pricing.nowLuna) + " per tile" + (r.selling ? "" : ", not selling") + "</small></button>";
          }).join("") + "</div>" +
          "<div class='adm-stats'>" + [[num(room.zones.length), "spaces"], [num(owners), "owners"], [num(tiles), "tiles sold"], [nim(room.sales.luna), "paid in " + num(room.sales.count) + (room.sales.count === 1 ? " sale" : " sales")], [num(room.online), "here now"]].map(function (s) {
            return "<div class='adm-stat'><b>" + s[0] + "</b><span>" + s[1] + "</span></div>";
          }).join("") + "</div>" +
          "<div class='adm-cols'><form id='room-form' novalidate><h2>Room</h2>" +
          "<div class='row'><input type='text' class='adm-input' data-room-name maxlength='48' value='" + esc(room.name) + "' aria-label='Room name'/><span>name players see</span></div>" +
          "<div class='row'><label><input type='checkbox' data-public" + (room.isPublic ? " checked" : "") + "/> Listed in the Rooms menu</label></div>" +
          (room.canStop ? "<div class='row'><label><input type='checkbox' data-selling" + (room.selling ? " checked" : "") + "/> Selling land</label></div>" : "") +
          "<h3>Price</h3><p class='hint'>" + esc(now) + ". Open orders keep their price.</p>" +
          "<div class='row'><label><input type='radio' name='own' value='0'" + (p.usesDefault ? " checked" : "") + "/> Use the default (" + nim(data.defaults.priceLuna) + ")</label>" +
          "<label><input type='radio' name='own' value='1'" + (p.usesDefault ? "" : " checked") + "/> Its own price</label></div>" +
          "<div id='own-price'" + (p.usesDefault ? " hidden" : "") + ">" + pricingHtml(p) + "</div>" +
          "<button type='submit' class='adm-btn'>Save room</button></form>" +
          "<div><h2>Sold land</h2>" + mapHtml(room) + "</div></div>" +
          (room.zones.length
            ? "<h3>Spaces</h3><div class='scroll'><table class='adm-table'><thead><tr><th>Space</th><th>Owner</th><th class='n'>Tiles</th><th>Since</th><th></th></tr></thead><tbody>" +
              room.zones.map(function (z) {
                return "<tr data-row='" + z.id + "'><td><span class='dot' style='background:hsl(" + z.hue + " 60% 55%)'></span><input type='text' class='adm-input' data-name maxlength='24' value='" + esc(z.name) + "' placeholder='" + esc(z.ownerName) + "&#39;s space' aria-label='Name of the space'/></td>" +
                  "<td>" + player(z.owner, z.ownerName) + "</td><td class='n'>" + num(z.tiles) + "</td><td>" + esc(day(z.since)) + "</td>" +
                  "<td><button type='button' class='adm-btn adm-btn--quiet' data-rename='" + z.id + "'>Rename</button></td></tr>";
              }).join("") + "</tbody></table></div>"
            : "") +
          (room.sales.latest.length
            ? "<h3>Latest sales</h3><div class='scroll'><table class='adm-table'><thead><tr><th>When</th><th>Player</th><th class='n'>Tiles</th><th class='n'>Paid</th></tr></thead><tbody>" +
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

    // ---- gold rooms

    var gold = null;
    var goldEl = document.getElementById("gold");
    var GOLD_MODES = [["off", "Off: no new gifts"], ["admin", "Admin only: for testing, players don't see it"], ["public", "On: every player can gift"]];

    function minutes(ms) { return Math.max(1, Math.round(ms / 60000)) + " min"; }
    function goldBlocked(g) { return gold.blocked.some(function (b) { return b.roomId === g.roomId && b.zoneId === g.zoneId; }); }
    function goldRow(g, action) {
      return "<tr><td>" + esc(g.where) + (g.test ? " (test)" : "") + (g.waitsForFunds ? " (waits for NIM in the payout wallet)" : "") + "</td><td>" + (g.donor ? player(g.donor, g.by) : esc(g.by) + " (Twitch sub)") + "</td><td class='n'>" + g.minutes + " min</td>" +
        "<td class='n'>" + nim(g.amountLuna) + "</td><td class='n'>" + nim(g.minedLuna) + "</td><td class='n'>" + num(g.players) + "</td><td>" + action + "</td></tr>";
    }
    function goldTable(rows) {
      return "<div class='scroll'><table class='adm-table'><thead><tr><th>Space</th><th>From</th><th class='n'>Time</th><th class='n'>Gold</th><th class='n'>Mined</th><th class='n'>Players</th><th></th></tr></thead><tbody>" + rows + "</tbody></table></div>";
    }
    function goldBlockButton(g) {
      return g.zoneId ? "<button type='button' class='adm-btn adm-btn--quiet' data-gold-block='" + esc(g.roomId) + "|" + g.zoneId + "'>Never here again</button>" : "";
    }
    async function loadGold() {
      gold = await api("/api/admin/gold-rooms");
      if (!gold) return;
      goldEl.hidden = false;
      var c = gold.current;
      goldEl.innerHTML = "<h2>Gold rooms</h2><div class='row'><select class='adm-input' id='gold-mode' aria-label='Who can gift a gold room'>" +
        GOLD_MODES.map(function (m) { return "<option value='" + m[0] + "'" + (m[0] === gold.mode ? " selected" : "") + ">" + m[1] + "</option>"; }).join("") + "</select></div>" +
        "<p class='hint'>Gifts already paid for still happen when this is off." +
        (gold.testPayments ? " Test payments: nothing is paid in or out." : "") +
        (gold.priceKnown ? "" : " The NIM price is unknown right now, so nobody can gift.") + "</p>" +
        (c
          ? "<h3>" + (c.state === "gold" ? "Gold now, " + minutes(c.msLeft) + " left" : "Turns gold in " + minutes(c.msLeft)) + "</h3>" + goldTable(goldRow(c, goldBlockButton(c))) +
            (c.where === "Public middle" ? "" : "<div class='row'><button type='button' class='adm-btn' id='gold-move'>Move it to the public middle now</button></div>")
          : "<p>No gold room right now.</p>") +
        (gold.queue.length ? "<h3>Waiting</h3>" + goldTable(gold.queue.map(function (g) { return goldRow(g, goldBlockButton(g)); }).join("")) : "") +
        (gold.latest.length ? "<h3>Latest</h3>" + goldTable(gold.latest.map(function (g) { return goldRow(g, g.zoneId && goldBlocked(g) ? "Blocked" : goldBlockButton(g)); }).join("")) : "") +
        "<p class='hint'>Paid for but not mined so far: " + nim(gold.leftoverLuna) + ".</p>" +
        "<h3>Twitch subs</h3><form id='gold-subs' novalidate><div class='row'><label><input type='checkbox' class='adm-switch' name='on'" + (gold.subs.on ? " checked" : "") + "/> A new or renewed sub turns the Resident's own space gold, or the public middle if it has none, for 5 minutes</label></div>" +
        "<div class='row'><span>$</span><input class='adm-input short' type='number' name='usd' step='any' min='0.01' max='20' value='" + gold.subs.usd + "' aria-label='Dollars per sub'/><span>in NIM for each sub, at most $</span>" +
        "<input class='adm-input short' type='number' name='dailyUsd' step='any' min='0.01' max='500' value='" + gold.subs.dailyUsd + "' aria-label='Dollars per day'/><span>a day. Today: $" + gold.subs.todayUsd.toFixed(2) + "</span>" +
        "<button type='submit' class='adm-btn'>Save</button></div>" +
        "<p class='hint'>This NIM comes from the payout wallet. What nobody mines stays there. Needs gold rooms on, or admin only.</p></form>" +
        (gold.blocked.length
          ? "<h3>Blocked spaces</h3>" + gold.blocked.map(function (b) {
              var room = data.rooms.find(function (r) { return r.id === b.roomId; });
              var z = room && room.zones.find(function (o) { return Number(o.id) === b.zoneId; });
              return "<div class='row'><span>" + esc(z ? z.name || z.ownerName : b.roomId + " " + b.zoneId) + "</span><button type='button' class='adm-btn adm-btn--quiet' data-gold-free='" + esc(b.roomId) + "|" + b.zoneId + "'>Allow again</button></div>";
            }).join("")
          : "");
      async function change(body, done) {
        try {
          await api("/api/admin/gold-rooms", body);
          say(done);
        } catch (err) { say(err.message, true); }
        await loadGold();
      }
      document.getElementById("gold-mode").addEventListener("change", function (e) { change({ mode: e.target.value }, "Saved."); });
      var subs = document.getElementById("gold-subs");
      subs.addEventListener("submit", function (e) {
        e.preventDefault();
        change({ subs: { on: subs.elements.on.checked, usd: Number(subs.elements.usd.value), dailyUsd: Number(subs.elements.dailyUsd.value) } }, "Saved.");
      });
      var move = document.getElementById("gold-move");
      if (move) move.addEventListener("click", function () {
        if (confirm("Move the gold out of this space at once? The rest of it goes on in the public middle.")) change({ toPlaza: true }, "Moved.");
      });
      goldEl.querySelectorAll("[data-gold-block], [data-gold-free]").forEach(function (b) {
        var on = b.dataset.goldBlock !== undefined;
        var at = (on ? b.dataset.goldBlock : b.dataset.goldFree).split("|");
        b.addEventListener("click", function () {
          if (on && !confirm("No gold rooms in this space any more? One that is on or waiting there goes to the public middle.")) return;
          change({ block: { roomId: at[0], zoneId: Number(at[1]), on: on } }, "Saved.");
        });
      });
    }

    // ---- late payments

    function orderHtml(o) {
      return "<div class='late" + (o.id === pickedOrder ? " late--picked" : "") + (o.refundedAt ? " late--done" : "") + "' id='o-" + esc(o.id) + "'>" +
        "<b>" + nim(o.amountLuna) + "</b> for " + num(o.tiles) + " tiles in " + esc(o.roomName) + ", ordered " + esc(when(o.createdAt)) + "<br/>" +
        "Refund to " + player(o.owner, o.ownerName) + "<br/>" +
        "<span class='mono'>" + esc(o.owner) + "</span>" +
        (o.txHash ? "<br/><span class='mono'>Paid in tx " + esc(o.txHash) + "</span>" : "") + "<br/>" +
        (o.refundedAt ? "Marked refunded " + esc(when(o.refundedAt)) : "<button type='button' class='adm-btn' data-done='" + esc(o.id) + "'>Mark as refunded</button>") +
        "</div>";
    }
    async function loadLate() {
      var orders = (await api("/api/admin/land/late")).orders;
      lateEl.hidden = false;
      lateEl.innerHTML = "<h2>Late payments</h2>" +
        "<p class='hint'>Paid too late for land someone else bought. Send the NIM back yourself, then mark it here.</p>" +
        (orders.length ? orders.map(orderHtml).join("") : "<p class='hint'>None</p>");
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
        general.outerHTML = admGate(0);
        return;
      }
      try {
        await refresh(true);
        await loadGold();
        await loadLate();
      } catch (e) {
        if (data) say(e.message, true);
        else general.outerHTML = admGate(e.status || "network error");
      }
    }
    void start();
  </script>
</body>
</html>`;
}
