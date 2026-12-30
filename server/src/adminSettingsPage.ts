import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
import { adminUiClientJs, adminUiCss } from "./adminUi.js";
import { HALL_GAMES, hallGameSwitch } from "./hall/catalog.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";

/** HTML shell for `/admin/settings` (read/write via `GET`/`PUT /api/admin/settings`). */
export function adminSettingsPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Settings - Admin - Nimiq Space</title>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${adminUiCss()}
  </style>
</head>
<body class="ms-site ms-site--wide">
  ${analyticsTopbarHtml("settings")}
  <h1 class="ms-doc-title">Settings</h1>
  <div id="panel">Loading…</div>
  <script>
    ${adminUiClientJs()}
    var token = "";
    var state = {};
    var MODES = [["off", "Off"], ["admin", "Admins"], ["on", "Everyone"]];
    var GROUPS = [
      ["Players", [
        { key: "playerUsernameSelfServiceEnabled", label: "Choose own username", hint: "Off: only admins set names" },
        { key: "playerBlocksEnabled", label: "Block a person", hint: "No chat, whispers, invitations or Go from them. Admins can't block or be blocked" },
        { key: "tutorialEnabled", label: "Nimiq Pay tutorial", hint: "For new Pay players", env: "tutorialEnvEnabled", envName: "TUTORIAL_ENABLED" },
        { key: "miningChallengeEnabled", label: "Mining Challenge", hint: "Captcha checks between players" },
        { key: "miningChallengeAdminSelfCheck", label: "Admin mining self-check", hint: "Try the captcha on yourself" }
      ]],
      ["Together", [
        { key: "guestMode", label: "Guests", hint: "Play without an account, in the Arcade. The front page leads straight there. Admins: <a href='/?play=guest'>Try it</a>", options: MODES, read: readPlain("guestMode") },
        { key: "friendsMode", label: "Friends", hint: "Friend list, requests and parties", options: MODES, read: readPlain("friendsMode") },
        { key: "homesMode", label: "Homes", hint: "A home with a front door, one room extra per player", options: MODES, read: readPlain("homesMode") },
        { key: "coursesMode", label: "Experiences", hint: "Games that players build in their own rooms", options: MODES, read: readPlain("coursesMode") },
        { key: "hallMode", label: "Experience Hall", hint: "Our own games, alone or against others", options: MODES, read: readPlain("hallMode") },
        ${HALL_GAMES.map(({ id, name }) => `{ key: "${hallGameSwitch(id)}", label: "${name}", hint: "In the Experience Hall, which has to be open too", options: MODES, read: readPlain("${hallGameSwitch(id)}") },`).join("\n        ")}
        { key: "atlasMode", label: "World map", hint: "All public rooms as islands: who is where, what is on. Saves which rooms a player visits", options: MODES, read: readPlain("atlasMode") }
      ]],
      ["World", [
        { key: "landMode", label: "Land", hint: "Sold for real NIM · <a href='/admin/land'>Prices</a>", options: MODES, read: readMode("landModeEffective"), envDefault: "LAND_ENABLED" },
        { key: "publicRoomsHallEnabled", label: "Public Rooms hall", hint: "Walkable hall of player rooms" },
        { key: "holidayMode", label: "Holiday decorations", hint: "Hub and Commons, by date on Auto", options: [["auto", "Auto"], ["off", "Off"], ["christmas", "Christmas"], ["new-year", "New Year"]], read: function (j) { return j.holidayMode || "auto"; } },
        { key: "buildUndoMode", label: "Undo while building", hint: "Take back your own last 20 steps. Players see it once they enter a room again", options: MODES, read: readMode("buildUndoModeEffective"), envDefault: "BUILD_UNDO_ENABLED" }
      ]],
      ["Shop", [
        { key: "shopEnabled", label: "Shop", hint: "Off: shows Coming soon", env: "shopEnvEnabled", envName: "SHOP_ENABLED" },
        { key: "shaperMode", label: "The Shaper", hint: "Everyone also needs the Shop on", options: MODES, read: readMode("shaperModeEffective"), envDefault: "SHAPER_ENABLED" },
        { key: "membershipMode", label: "Membership", hint: "Sold for real NIM. On: 3 rooms and 3 visits a day without one", options: MODES, read: readPlain("membershipMode") }
      ]],
      ["Replay", [
        { key: "roomRecordingEnabled", label: "Record rooms", hint: "Everything a room is told, for <a href='/admin/replay'>Session replay</a>. Kept 90 days. Games in the Experience Hall are always recorded" },
        { key: "playTraceEnabled", label: "Record mouse and view", hint: "Mouse on desktop, size and zoom of the view on all devices. Kept 30 days" },
        { key: "aiReviewEnabled", label: "AI review", hint: "Sends what admins ask about to Anthropic. Players can keep their name and messages out", env: "aiKeyConfigured", envName: "ANTHROPIC_API_KEY", locked: "Needs a key" }
      ]]
    ];
    /** Changes that move players or open real-money sales ask first. */
    var CONFIRM = {
      "landMode:on": "Open Land to everyone? Players can buy with real NIM.",
      "landMode:admin": "Limit Land to admins? Players inside are moved to the Commons.",
      "landMode:off": "Close Land? Everyone inside is moved to the Commons.",
      "shaperMode:admin": "Limit The Shaper to admins? Players inside are moved out.",
      "shaperMode:off": "Close The Shaper? Everyone inside is moved out.",
      "publicRoomsHallEnabled:false": "Close the Public Rooms hall? Everyone inside is moved to the Commons.",
      "roomRecordingEnabled:true": "Record all rooms from now on? The Privacy Policy that says so has to be live.",
      "playTraceEnabled:true": "Record the mouse and view of players from now on? The Privacy Policy that says so has to be live.",
      "aiReviewEnabled:true": "Let admins send play data to Anthropic? The Privacy Policy that says so has to be live.",
      "membershipMode:on": "Open membership to everyone? Players can pay with real NIM, and those without one get 3 rooms and 3 visits a day. Rooms they already have stay.",
      "membershipMode:off": "Close membership? Nobody can buy one. Members keep what they paid for.",
      "guestMode:on": "Let everybody play without an account? The Terms and the Privacy Policy that say so have to be live.",
      "guestMode:admin": "Limit guests to admins who try it? Guests who are playing are sent to the front page.",
      "guestMode:off": "Close the Arcade? Guests are sent to the front page, players who are there to the Hub.",
      "friendsMode:admin": "Limit friends to admins? Parties of other players end. Friend lists are kept.",
      "friendsMode:off": "Close friends? Parties end. Friend lists are kept.",
      "homesMode:admin": "Limit homes to admins? Private homes of other players stay shut, also for people with the code.",
      "homesMode:off": "Close homes? Private homes stay shut, also for people with the code.",
      "coursesMode:admin": "Limit experiences to admins? Other players who are playing one are taken out of it.",
      "coursesMode:off": "Close experiences? Everyone who is playing one is taken out of it.",
      "hallMode:admin": "Limit the Experience Hall to admins? Other players in it are sent back. Results are kept.",
      "hallMode:off": "Close the Experience Hall? Everyone in it is sent back. Results are kept.",
      ${HALL_GAMES.map(({ id, name }) => `"${hallGameSwitch(id)}:admin": "Limit ${name} to admins? Other players in it are sent back. Results are kept.",
      "${hallGameSwitch(id)}:off": "Close ${name}? Everyone in it is sent back. Results are kept.",`).join("\n      ")}
      "shopEnabled:false": "Close the Shop? Players in The Shaper are moved out."
    };
    /** The server reports "public" for what the setting calls "on". */
    function readMode(key) {
      return function (j) { return j[key] === "public" ? "on" : String(j[key] || "off"); };
    }
    function readPlain(key) {
      return function (j) { return j[key] || "off"; };
    }
    /** Saves one change; on failure the controls go back to what the server has. */
    async function save(body) {
      try {
        var r = await fetch("/api/admin/settings", {
          method: "PUT",
          headers: { authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (r.ok) {
          state = await r.json();
          admToast("Saved");
          return true;
        }
        admToast(r.status === 401 ? "Session expired. Sign in again." : r.status === 400 ? "Not a valid value" : "Save failed (" + r.status + ")", true);
      } catch (e) {
        admToast("Network error", true);
      }
      return false;
    }
    function rowHtml(s) {
      var locked = s.env && state[s.env] === false;
      var id = "adm-" + s.key;
      var tag = locked
        ? "<span class='adm-tag' title='" + s.envName + " in the deploy env'>" + (s.locked || "Locked by env") + "</span>"
        : s.envDefault && !state[s.key] ? "<span class='adm-tag' title='" + s.envDefault + " in the deploy env'>From env</span>" : "";
      var control;
      if (s.options) {
        var current = s.read(state);
        control = "<div class='adm-seg' role='radiogroup' aria-labelledby='" + id + "'>" + s.options.map(function (o) {
          return "<label><input type='radio' name='" + s.key + "' value='" + o[0] + "'" + (o[0] === current ? " checked" : "") + "/><span>" + o[1] + "</span></label>";
        }).join("") + "</div>";
      } else {
        control = "<input type='checkbox' role='switch' class='adm-switch' name='" + s.key + "' aria-labelledby='" + id + "'" +
          (state[s.key] === true && !locked ? " checked" : "") + (locked ? " disabled" : "") + "/>";
      }
      return "<div class='adm-row'><div class='adm-label'><span id='" + id + "'>" + s.label + "</span>" + tag + "<small>" + s.hint + "</small></div>" + control + "</div>";
    }
    function render() {
      var panel = document.getElementById("panel");
      var active = document.activeElement;
      var focus = active && active.name ? "[name='" + active.name + "']" + (active.type === "radio" ? ":checked" : "") : "";
      var wallets = document.getElementById("stream-wallets");
      var draft = wallets && wallets.value !== wallets.defaultValue ? wallets.value : null;
      var cards = GROUPS.map(function (g) {
        return "<section class='adm-card'><h2>" + g[0] + "</h2>" + g[1].map(rowHtml).join("") + "</section>";
      });
      panel.innerHTML = "<div class='adm-cols'><div>" + cards[0] + cards[1] +
        "<section class='adm-card'><h2>Streaming</h2><div class='adm-row'><div class='adm-label'><span id='adm-stream'>Stream wallets</span>" +
        (state.streamObserverEnvConfigured ? "<span class='adm-tag' title='STREAM_OBSERVER_ADDRESSES in the deploy env'>Plus env</span>" : "") +
        "<small>Can watch with ?stream=1, comma-separated</small></div>" +
        "<button type='button' class='adm-btn' id='save-stream'>Save</button>" +
        "<textarea class='adm-text' id='stream-wallets' aria-labelledby='adm-stream' rows='2' placeholder='NQ…'>" + esc(state.streamObserverAddresses) + "</textarea></div></section></div><div>" + cards[2] + cards[3] + cards[4] + "</div></div>";
      if (draft !== null) document.getElementById("stream-wallets").value = draft;
      if (focus) { var el = panel.querySelector(focus); if (el) el.focus(); }
    }
    document.getElementById("panel").addEventListener("change", async function (e) {
      var el = e.target;
      if (!el.name) return;
      var value = el.type === "checkbox" ? el.checked : el.value;
      // Going from off to admins takes nothing away from anybody.
      var row = GROUPS.flatMap(function (g) { return g[1]; }).find(function (s) { return s.key === el.name; });
      var question = value === "admin" && row.read(state) === "off" ? "" : CONFIRM[el.name + ":" + value];
      if (question && !confirm(question)) { render(); return; }
      var body = {};
      body[el.name] = value;
      await save(body);
      render();
    });
    document.getElementById("panel").addEventListener("click", async function (e) {
      if (e.target.id !== "save-stream") return;
      var box = document.getElementById("stream-wallets");
      if (await save({ streamObserverAddresses: box.value })) {
        box.value = box.defaultValue = String(state.streamObserverAddresses || "");
        render();
      }
    });
    async function load() {
      var panel = document.getElementById("panel");
      if (!panel) return;
      token = readAuthToken();
      if (!token) { panel.innerHTML = admGate(0); return; }
      try {
        var r = await fetch("/api/admin/settings", {
          headers: { authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (!r.ok) { panel.innerHTML = admGate(r.status); return; }
        state = await r.json();
        render();
      } catch (e) {
        panel.innerHTML = admGate("network error");
      }
    }
    load();
  </script>
</body>
</html>`;
}
