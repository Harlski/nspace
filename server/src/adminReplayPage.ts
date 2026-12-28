import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminPlayerLinkClientJs, adminPlayerLinkCss } from "./adminPlayerLinkSnippet.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";
import { replayTabsClientJs, replayTabsCss, replayTabsHtml } from "./replay/pageTabs.js";

/**
 * HTML shell for `/admin/replay`: find a visit to watch, a room to see the heatmap of, new
 * players, unusual miners and Moments. They open in `/replay.html` (client). The filters are in
 * the URL, so Back returns to the same list. The tabs after Heatmaps are in `replay/pageTabs.ts`.
 */
export function adminReplayPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Session replay - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
    ${adminPlayerLinkCss()}
    .rp-dates { display: inline-flex; align-items: center; gap: 0.4rem; color: #8b9cb3; }
    .rp-check { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.82rem; font-weight: 400; color: #b8c5d9; }
    .rp-check input { accent-color: var(--ms-accent, #2b5ea7); }
    .rp-num { text-align: right !important; font-variant-numeric: tabular-nums; }
    .rp-snags { display: flex; flex-wrap: wrap; gap: 0.25rem; }
    .rp-snags .adm-badge { text-transform: none; }
    .rp-watch { color: var(--ms-link, #79b8ff); font-weight: 600; text-decoration: none; }
    .rp-also { display: none; }
    @media (max-width: 640px) {
      .rp-also { display: table-row; }
      .ms-site .adm-table .rp-also td { padding-top: 0; border-top: 0; font-size: 0.78rem; font-weight: 400; color: #8b9cb3; }
      .rp-dates { display: flex; width: 100%; }
      .rp-dates .adm-input { flex: 1; padding: 0 0.4rem; }
      #filters select { flex: 1 1 34%; padding: 0 0.4rem; }
      #filters #snag { flex-basis: 56%; }
      #stats span { display: block; line-height: 1.3; }
      #stats { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (pointer: coarse) {
      .rp-check { min-height: 2.6rem; }
      .rp-check input { width: 1.25rem; height: 1.25rem; }
      .adm-table .rp-watch, .adm-table .admin-player-link { display: inline-block; padding: 0.5rem 0; }
    }
    .rp-busy { opacity: 0.5; pointer-events: none; }
    .rp-note { margin: 0 0 1rem; }
    .rp-note a { color: #7ab8ff; }
    ${replayTabsCss()}
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("replay")}
  <h1 class="ms-doc-title">Session replay</h1>
  <div id="gate"></div>
  <div id="page" hidden>
    <div class="adm-bar">
      <div class="adm-seg" id="view">
        <button type="button" data-view="visits">Visits</button><button type="button" data-view="rooms">Heatmaps</button><button type="button" data-view="first">New players</button><button type="button" data-view="auto">Automation</button><button type="button" data-view="moments">Moments</button>
      </div>
      <div class="adm-seg" id="preset">
        <button type="button" data-days="1">Today</button><button type="button" data-days="7">7 days</button><button type="button" data-days="30">30 days</button><button type="button" data-days="90">90 days</button>
      </div>
      <span class="rp-dates"><input class="adm-input" type="date" id="from" aria-label="From (UTC day)"/>-<input class="adm-input" type="date" id="to" aria-label="To (UTC day)"/>UTC</span>
    </div>
    <div class="adm-bar" id="filters">
      <input class="adm-input adm-input--grow" id="player" type="search" placeholder="Username or wallet" aria-label="Username or wallet" autocomplete="off"/>
      <select class="adm-input" id="room" aria-label="Room"><option value="">All rooms</option></select>
      <select class="adm-input" id="device" aria-label="Device">
        <option value="">All devices</option><option value="phone">Phone</option><option value="tablet">Tablet</option><option value="desktop">Desktop</option>
      </select>
      <select class="adm-input" id="snag" aria-label="Snags">
        <option value="">With or without snags</option><option value="any">Any snag</option><option value="blocked">Blocked clicks</option><option value="repeat">Repeated clicks</option><option value="mine_left">Unfinished mining</option><option value="mine_empty">Clicked empty blocks</option><option value="refused">Refused by the game</option>
      </select>
      <select class="adm-input" id="sort" aria-label="Sort by">
        <option value="recent">Newest first</option><option value="snags">Most snags</option><option value="active">Longest played</option>
      </select>
      <label class="rp-check" id="idleBox"><input type="checkbox" id="idle"/>Include visits with no actions</label>
    </div>
    ${replayTabsHtml()}
    <div class="adm-stats" id="stats"></div>
    <section class="adm-card" id="list"></section>
    <p class="adm-hint rp-note" id="note"></p>
  </div>
  <script>
(function () {
  ${adminUiClientJs()}
  ${adminPlayerLinkClientJs()}
  var PER_PAGE = 25;
  var DAY = 86400000;
  var FIELDS = ["player", "room", "device", "snag", "sort"];
  var VIEWS = ["visits", "rooms", "first", "auto", "moments"];
  /** Which filters each view uses. */
  var USES = { visits: FIELDS.concat("idleBox"), first: ["device"] };
  var state;
  /** Only the latest request may draw. */
  var turn = 0;
  function $(id) { return document.getElementById(id); }
  function utcDay(t) { return new Date(t).toISOString().slice(0, 10); }
  function isDay(s) { return /^\\d{4}-\\d{2}-\\d{2}$/.test(s || "") && !isNaN(Date.parse(s)); }
  function plural(n, one) { return n.toLocaleString("en") + " " + one + (n === 1 ? "" : "s"); }
  function num(n) { return Number(n || 0).toLocaleString("en"); }
  function lasted(ms) {
    var s = Math.round(ms / 1000);
    if (s < 60) return s + "s";
    var m = Math.round(s / 60);
    return m < 60 ? m + " min" : Math.floor(m / 60) + "h " + (m % 60) + "m";
  }
  function percent(n, of) { return of ? Math.round(n / of * 100) + "%" : "-"; }

  function readUrl() {
    var q = new URLSearchParams(location.search);
    var s = {
      view: VIEWS.indexOf(q.get("view")) > 0 ? q.get("view") : "visits",
      stop: ["arrive", "walk", "mine", "nim"].indexOf(q.get("stop")) >= 0 ? q.get("stop") : "",
      from: isDay(q.get("from")) ? q.get("from") : utcDay(Date.now() - 6 * DAY),
      to: isDay(q.get("to")) ? q.get("to") : utcDay(Date.now()),
      idle: q.get("idle") === "1",
      page: Math.max(0, Number(q.get("page")) || 0),
    };
    FIELDS.forEach(function (f) { s[f] = q.get(f) || ""; });
    if (!s.sort) s.sort = "recent";
    return s;
  }
  function writeUrl() {
    var q = new URLSearchParams();
    if (state.view !== "visits") q.set("view", state.view);
    q.set("from", state.from);
    q.set("to", state.to);
    FIELDS.forEach(function (f) { if (state[f] && !(f === "sort" && state[f] === "recent")) q.set(f, state[f]); });
    if (state.idle) q.set("idle", "1");
    if (state.stop) q.set("stop", state.stop);
    if (state.page) q.set("page", state.page);
    history.replaceState(null, "", "?" + q);
  }
  function press(root, attr, value) {
    root.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute(attr) === value)); });
  }
  function drawControls() {
    var days = Math.round((Date.parse(state.to) - Date.parse(state.from)) / DAY) + 1;
    press($("view"), "data-view", state.view);
    press($("preset"), "data-days", state.to === utcDay(Date.now()) ? String(days) : "");
    $("from").value = state.from;
    $("to").value = state.to;
    $("from").max = $("to").max = utcDay(Date.now());
    var used = USES[state.view] || [];
    $("filters").hidden = !used.length;
    FIELDS.concat("idleBox").forEach(function (f) { $(f).hidden = used.indexOf(f) < 0; });
    $("stats").hidden = state.view !== "visits";
    if (answerFor !== askedFor()) { $("answer").hidden = true; answerFor = ""; }
    void loadAi();
    void drawSaved();
    FIELDS.forEach(function (f) { if (f !== "room") $(f).value = state[f]; });
    $("idle").checked = state.idle;
  }
  function fail(out) {
    if (!out.status || out.status === 401 || out.status === 403) {
      $("page").hidden = true;
      $("gate").innerHTML = admGate(out.status || "network error");
      return;
    }
    $("stats").innerHTML = "";
    $("list").innerHTML = "<p class='adm-empty'>" + (
      out.body.error === "player_not_found" ? "No player with that name or wallet"
        : out.body.error === "analytics_service_unavailable" ? "The Analytics Service is not running, and it reads the logs for this page. Visits are still being recorded. On a dev machine, start it with <code>npm run dev:analytics</code>"
        : esc(admError(out))) + "</p>";
  }

  /** The room filter lists what the chosen days have. Loaded once per range. */
  var roomsFor = "";
  var roomsResult = null;
  function loadRooms() {
    var range = state.from + state.to;
    if (range !== roomsFor) {
      roomsFor = range;
      roomsResult = admApi("/api/admin/replay/rooms?" + new URLSearchParams({ from: state.from, to: state.to }));
    }
    return roomsResult;
  }
  function roomLabel(names, id) { return names && names[id] ? names[id] : id; }
  async function fillRoomFilter() {
    var range = state.from + state.to;
    var out = await loadRooms();
    if (range !== state.from + state.to) return;
    if (!out.ok) { roomsFor = ""; return; }
    var rooms = out.body.rooms.slice();
    if (state.room && !rooms.some(function (r) { return r.roomId === state.room; })) rooms.unshift({ roomId: state.room });
    $("room").innerHTML = "<option value=''>All rooms</option>" + rooms.map(function (r) {
      return "<option value='" + esc(r.roomId) + "'>" + esc(roomLabel(out.body.roomNames, r.roomId)) + (r.sessions ? " (" + num(r.sessions) + ")" : "") + "</option>";
    }).join("");
    $("room").value = state.room;
  }

  function snagHtml(s) {
    var out = "";
    if (s.blocked) out += "<span class='adm-badge adm-badge--amber'>" + num(s.blocked) + " blocked</span>";
    if (s.repeats) out += "<span class='adm-badge adm-badge--amber'>" + num(s.repeats) + " repeated</span>";
    if (s.mineLeft) out += "<span class='adm-badge'>" + num(s.mineLeft) + " unfinished</span>";
    if (s.mineEmpty) out += "<span class='adm-badge'>" + num(s.mineEmpty) + " empty</span>";
    if (s.refused) out += "<span class='adm-badge'>" + num(s.refused) + " refused</span>";
    if (s.leftAfterSnag) out += "<span class='adm-badge adm-badge--amber' title='Signed out within 20 seconds of a snag'>left right after</span>";
    return out ? "<div class='rp-snags'>" + out + "</div>" : "<span class='adm-dim'>-</span>";
  }
  function didHtml(s) {
    var parts = [plural(s.clicks, "click")];
    if (s.mined) parts.push(num(s.mined) + " mined");
    if (s.built) parts.push(num(s.built) + " built");
    if (s.chats) parts.push(plural(s.chats, "message"));
    return parts.join(", ");
  }
  /** On a phone: what the hidden columns say, on a line below the row it goes with. */
  function alsoRow(attrs, parts) {
    parts = parts.filter(Boolean);
    return parts.length ? "<tr class='rp-also' " + attrs + "><td colspan='8'>" + parts.join(" · ") + "</td></tr>" : "";
  }
  function roomsText(rooms) { return esc(rooms.slice(0, 2).join(", ")) + (rooms.length > 2 ? " +" + (rooms.length - 2) : ""); }
  function visitHref(s) { return "/replay.html?session=" + encodeURIComponent(s.sessionId) + "&day=" + s.day; }
  function visitRow(s, names) {
    var who = s.address.indexOf("guest:") === 0 ? esc(s.player.displayName)
      : admIdentImg(s.address) + adminPlayerLinkHtml({ wallet: s.address, username: s.player.username, displayName: s.player.displayName });
    var rooms = s.rooms.map(function (r) { return roomLabel(names, r); });
    var device = [s.device, s.nimiqPay ? "Nimiq Pay" : ""].filter(Boolean).join(", ");
    var href = "data-href='" + esc(visitHref(s)) + "'";
    return "<tr " + href + ">" +
      "<td class='adm-nowrap'>" + who + "</td>" +
      "<td class='adm-nowrap adm-dim'>" + admDate(s.startedAt) + (s.live ? " <span class='adm-badge adm-badge--green'>online</span>" : "") + "</td>" +
      "<td class='adm-nowrap rp-num'>" + lasted(s.activeMs) + "</td>" +
      "<td class='adm-hide-sm adm-dim' title='" + esc(rooms.join(", ")) + "'>" + roomsText(rooms) + "</td>" +
      "<td class='adm-hide-sm adm-dim'>" + didHtml(s) + "</td>" +
      "<td class='adm-hide-sm adm-dim'>" + esc(device || "-") + "</td>" +
      "<td>" + snagHtml(s) + "</td>" +
      "<td><a class='rp-watch' href='" + esc(visitHref(s)) + "'>Watch</a></td></tr>" +
      alsoRow(href, [roomsText(rooms), didHtml(s), esc(device)]);
  }
  function stat(value, label) { return "<div class='adm-stat'><b>" + value + "</b><span>" + label + "</span></div>"; }
  async function showVisits(mine) {
    var q = new URLSearchParams({ from: state.from, to: state.to, sort: state.sort, limit: PER_PAGE, offset: state.page * PER_PAGE });
    ["player", "room", "device", "snag"].forEach(function (f) { if (state[f]) q.set(f, state[f]); });
    if (state.idle) q.set("idle", "1");
    void fillRoomFilter();
    var out = await admApi("/api/admin/replay/sessions?" + q);
    if (mine !== turn) return;
    if (!out.ok) { fail(out); return; }
    var b = out.body, sum = b.summary;
    if (!b.sessions.length && state.page > 0) { state.page = 0; void show(); return; }
    $("stats").innerHTML = stat(num(b.total), b.total === 1 ? "visit" : "visits") + stat(num(sum.players), sum.players === 1 ? "player" : "players") +
      stat(lasted(sum.medianActiveMs), "active time, median") +
      stat(percent(sum.withSnags, b.total), "of visits have a snag") +
      stat(percent(sum.leftAfterSnag, b.total), "left within 20s of one");
    $("list").innerHTML = b.sessions.length
      ? "<div class='adm-scroll'><table class='adm-table'><thead><tr><th>Player</th><th>Started</th><th class='rp-num'>Active</th><th class='adm-hide-sm'>Rooms</th><th class='adm-hide-sm'>Did</th><th class='adm-hide-sm'>Device</th><th>Snags</th><th></th></tr></thead><tbody>" +
        b.sessions.map(function (s) { return visitRow(s, b.roomNames); }).join("") + "</tbody></table></div>" + admPager(state.page, Math.ceil(b.total / PER_PAGE))
      : "<p class='adm-empty'>No visits match</p>";
    $("note").textContent = "Snags are moments where the game may have been in the way: a click with no way to get there, the same tile clicked three times or more in a row, mining that was started and not finished, a click on a block with no NIM left, or something the game refused. Older visits do not have all of these.";
    admLoadIdenticons($("list"));
  }
  function heatHref(id, name) { return "/replay.html?" + new URLSearchParams({ room: id, name: name, from: state.from, to: state.to }); }
  async function showRooms(mine) {
    var out = await loadRooms();
    if (mine !== turn) return;
    if (!out.ok) { roomsFor = ""; fail(out); return; }
    var rows = out.body.rooms;
    $("list").innerHTML = rows.length
      ? "<div class='adm-scroll'><table class='adm-table'><thead><tr><th>Room</th><th class='rp-num'>Players</th><th class='rp-num'>Visits</th><th class='rp-num adm-hide-sm'>Walks</th><th class='rp-num'>Snags</th><th></th></tr></thead><tbody>" +
        rows.map(function (r) {
          var name = roomLabel(out.body.roomNames, r.roomId), href = esc(heatHref(r.roomId, name));
          return "<tr data-href='" + href + "'><td>" + esc(name) + "</td><td class='rp-num'>" + num(r.players) + "</td><td class='rp-num'>" + num(r.sessions) +
            "</td><td class='rp-num adm-hide-sm'>" + num(r.walks) + "</td><td class='rp-num'>" + num(r.snags) + "</td><td><a class='rp-watch' href='" + href + "'>Heatmap</a></td></tr>";
        }).join("") + "</tbody></table></div>"
      : "<p class='adm-empty'>Nobody played on these days</p>";
    $("note").textContent = "Where players walk, wait, click, get stuck, mine and build, added up over the chosen days and drawn on the room as it is now.";
  }

  async function show() {
    var mine = ++turn;
    writeUrl();
    drawControls();
    $("page").hidden = false;
    $("list").classList.add("rp-busy");
    if (!$("list").innerHTML) $("list").innerHTML = "<p class='adm-empty'>Reading the logs…</p>";
    await ({ visits: showVisits, rooms: showRooms, first: showFirst, auto: showAuto, moments: showMoments })[state.view](mine);
    if (mine === turn) $("list").classList.remove("rp-busy");
  }
  function change(patch) {
    state.page = 0;
    Object.assign(state, patch);
    void show();
  }
  $("view").addEventListener("click", function (e) {
    var b = e.target.closest("[data-view]");
    if (b) change({ view: b.dataset.view });
  });
  $("preset").addEventListener("click", function (e) {
    var b = e.target.closest("[data-days]");
    if (b) change({ from: utcDay(Date.now() - (Number(b.dataset.days) - 1) * DAY), to: utcDay(Date.now()) });
  });
  ["from", "to"].forEach(function (id) {
    $(id).addEventListener("change", function () {
      var v = this.value;
      if (!isDay(v)) { drawControls(); return; }
      var from = id === "from" ? v : state.from, to = id === "to" ? v : state.to;
      if (from > to) from = to = v;
      if (Date.parse(to) - Date.parse(from) > 91 * DAY) {
        admToast("At most 92 days at once", true);
        if (id === "from") to = utcDay(Date.parse(from) + 91 * DAY); else from = utcDay(Date.parse(to) - 91 * DAY);
      }
      change({ from: from, to: to });
    });
  });
  FIELDS.forEach(function (f) {
    $(f).addEventListener("change", function () {
      var patch = {};
      patch[f] = this.value.trim();
      change(patch);
    });
  });
  $("idle").addEventListener("change", function () { change({ idle: this.checked }); });
  $("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-page]");
    var tr = e.target.closest("tr[data-href]");
    if (b) { state.page = Number(b.dataset.page); void show(); }
    else if (tr && tr.dataset.href !== "#" && !e.target.closest("a, button")) location.href = tr.dataset.href;
  });
  ${replayTabsClientJs()}
  state = readUrl();
  if (readAuthToken()) void show(); else $("gate").innerHTML = admGate(0);
})();
  </script>
</body>
</html>`;
}
