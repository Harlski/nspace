import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
  analyticsTopbarCss,
  analyticsTopbarHtml,
} from "./analyticsTopbar.js";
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
    .mono { font-size: 0.84rem; }
    .set-panel { max-width: 36rem; margin: 0.75rem 0 1.25rem; padding: 0.85rem 1rem; border: 1px solid #263348; border-radius: 10px; background: #0f1622; }
    .set-panel h2 { margin: 0 0 0.5rem; font-size: 0.95rem; color: #c8d4e4; font-weight: 600; }
    .set-row { display: flex; align-items: flex-start; gap: 0.65rem; flex-wrap: wrap; }
    .set-row label { font-size: 0.82rem; color: #b8c5d9; line-height: 1.45; cursor: pointer; flex: 1 1 12rem; min-width: 0; }
    .set-actions { margin-top: 0.75rem; display: flex; gap: 0.45rem; align-items: center; flex-wrap: wrap; }
    .set-actions button {
      background: var(--ms-accent); color: #eef6ff; border: 1px solid var(--ms-accent-hover-border);
      border-radius: 6px; padding: 0.4rem 0.75rem; cursor: pointer; font: inherit; font-size: 0.82rem;
    }
    .set-hint { font-size: 0.76rem; color: #6b7d95; margin: 0.35rem 0 0; line-height: 1.45; }
    .set-text {
      width: 100%; box-sizing: border-box; min-height: 3.2rem; resize: vertical;
      background: #0a1018; color: #d8e2f0; border: 1px solid #263348; border-radius: 6px;
      padding: 0.45rem 0.55rem; font: inherit; font-size: 0.82rem; line-height: 1.45;
    }
    .err { color: #f87171; font-size: 0.82rem; }
    .ok { color: #86efac; font-size: 0.78rem; }
    #panel.ms-panel { max-width: 48rem; }
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("settings")}
  <h1 class="ms-doc-title">Settings</h1>
  <div id="panel" class="ms-panel mono">Loading…</div>
  <script>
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
    function escHtml(s) {
      return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/"/g, "&quot;");
    }
    async function saveSettings(token, body, msgEl) {
      if (!msgEl) return false;
      msgEl.hidden = true;
      try {
        var pr = await fetch("/api/admin/settings", {
          method: "PUT",
          headers: {
            authorization: "Bearer " + token,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
        if (pr.status === 400) {
          msgEl.textContent = "Invalid Nimiq address - check format (with or without spaces).";
          msgEl.className = "err";
          msgEl.hidden = false;
          return false;
        }
        if (!pr.ok) {
          msgEl.textContent = "Save failed (" + pr.status + ").";
          msgEl.className = "err";
          msgEl.hidden = false;
          return false;
        }
        msgEl.textContent = "Saved.";
        msgEl.className = "ok";
        msgEl.hidden = false;
        return true;
      } catch {
        msgEl.textContent = "Network error.";
        msgEl.className = "err";
        msgEl.hidden = false;
        return false;
      }
    }
    async function load() {
      var panel = document.getElementById("panel");
      if (!panel) return;
      var token = readAuthToken();
      if (!token) {
        panel.innerHTML =
          "<p class='err'>Not signed in.</p><p class='set-hint'>Open <a href='/admin'>Admin</a>, sign in, then return here.</p>";
        return;
      }
      try {
        var r = await fetch("/api/admin/settings", {
          headers: { authorization: "Bearer " + token },
          cache: "no-store",
        });
        if (r.status === 403) {
          panel.innerHTML =
            "<p class='err'>Forbidden</p><p class='set-hint'>Server admin wallet only.</p>";
          return;
        }
        if (!r.ok) {
          panel.innerHTML = "<p class='err'>Failed to load (" + r.status + ").</p>";
          return;
        }
        var j = await r.json();
        var on = Boolean(j.playerUsernameSelfServiceEnabled);
        var streamAddrs = String(j.streamObserverAddresses || "");
        var envStream = Boolean(j.streamObserverEnvConfigured);
        var streamActive = Boolean(j.streamObserverAllowlistConfigured);
        var tutorialOn = Boolean(j.tutorialEnabled);
        var tutorialEnvOn = j.tutorialEnvEnabled !== false;
        var tutorialActive = tutorialOn && tutorialEnvOn;
        var shopOn = j.shopEnabled !== false;
        var shopEnvOn = j.shopEnvEnabled !== false;
        var shopActive = shopOn && shopEnvOn;
        var hallOn = j.publicRoomsHallEnabled !== false;
        var miningOn = j.miningChallengeEnabled === true;
        var selfCheckOn = j.miningChallengeAdminSelfCheck !== false;
        var shaperEff = String(j.shaperModeEffective || "off");
        var shaperEnv = String(j.shaperModeEnv || "off");
        var shaperFromEnv = !j.shaperMode;
        var shaperLabel = { off: "Off", admin: "Admin only", public: "On" };
        var landEff = String(j.landModeEffective || "off");
        var landEnv = String(j.landModeEnv || "off");
        function landRadio(value, effValue, label, desc) {
          return (
            "<div class='set-row'>" +
            "<input type='radio' name='land-mode' id='land-mode-" + value + "' value='" + value + "' " +
            (landEff === effValue ? "checked " : "") + "/>" +
            "<label for='land-mode-" + value + "'><strong>" + label + "</strong>: " + desc + "</label></div>"
          );
        }
        function shaperRadio(value, effValue, label, desc) {
          return (
            "<div class='set-row'>" +
            "<input type='radio' name='shaper-mode' id='shaper-mode-" + value + "' value='" + value + "' " +
            (shaperEff === effValue ? "checked " : "") + "/>" +
            "<label for='shaper-mode-" + value + "'><strong>" + label + "</strong> - " + desc + "</label>" +
            "</div>"
          );
        }
        var holidayMode = String(j.holidayMode || "auto");
        function holidayRadio(value, label, desc) {
          return (
            "<div class='set-row'>" +
            "<input type='radio' name='holiday-mode' id='holiday-mode-" + value + "' value='" + value + "' " +
            (holidayMode === value ? "checked " : "") + "/>" +
            "<label for='holiday-mode-" + value + "'><strong>" + label + "</strong> - " + desc + "</label>" +
            "</div>"
          );
        }
        panel.innerHTML =
          "<div class='set-panel'>" +
          "<h2>Usernames</h2>" +
          "<div class='set-row'>" +
          "<input type='checkbox' id='self-username' " +
          (on ? "checked " : "") +
          "/>" +
          "<label for='self-username'>Allow players to set their own username (alphanumeric, max 12). When off, only admins can assign names.</label>" +
          "</div>" +
          "<p class='set-hint'>In-game admins can still set names via profile moderation while this is off.</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-username-btn'>Save</button>" +
          "<span id='save-username-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Stream cinema wallet</h2>" +
          "<p class='set-hint'>Wallets allowed to connect with <code>?stream=1</code> (OBS / broadcast observer). Comma-separated for multiple bots. Spaces optional - grouped or compact both work.</p>" +
          "<textarea class='set-text' id='stream-wallets' rows='2' placeholder='NQXX XXXX XXXX …'>" +
          escHtml(streamAddrs) +
          "</textarea>" +
          (envStream
            ? "<p class='set-hint'>Also configured via <code>STREAM_OBSERVER_ADDRESSES</code> env (merged with this list).</p>"
            : "") +
          "<p class='set-hint'>" +
          (streamActive
            ? "Stream observer mode is <strong>enabled</strong> (at least one wallet configured)."
            : "Stream observer mode is <strong>disabled</strong> until a wallet is set here or in env.") +
          "</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-stream-btn'>Save</button>" +
          "<span id='save-stream-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Nimiq Pay tutorial</h2>" +
          "<div class='set-row'>" +
          "<input type='checkbox' id='tutorial-enabled' " +
          (tutorialOn ? "checked " : "") +
          (tutorialEnvOn ? "" : "disabled ") +
          "/>" +
          "<label for='tutorial-enabled'>Enable first-contact tutorial for Nimiq Pay mini-app sign-ins (Tutorial Room, mine + door lesson).</label>" +
          "</div>" +
          (tutorialEnvOn
            ? "<p class='set-hint'>When off, Pay players skip the lesson and enter the Hub. Admins can still reach Tutorial Room via teleporter / staging. When on, new and incomplete Pay wallets enter Tutorial Room on sign-in.</p>"
            : "<p class='set-hint'>Off by default. Set deploy env <code>TUTORIAL_ENABLED=1</code> to allow this toggle (unset or <code>0</code> keeps the learner flow disabled).</p>") +
          "<p class='set-hint'>" +
          (tutorialActive
            ? "Tutorial is <strong>live</strong> for new and incomplete Pay sessions."
            : tutorialEnvOn
              ? "Tutorial is <strong>off</strong> (Pay players go straight to the Hub)."
              : "Tutorial is <strong>off</strong> (env not enabled).") +
          "</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-tutorial-btn'" +
          (tutorialEnvOn ? "" : " disabled") +
          ">Save</button>" +
          "<span id='save-tutorial-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Shop</h2>" +
          "<div class='set-row'>" +
          "<input type='checkbox' id='shop-enabled' " +
          (shopOn ? "checked " : "") +
          (shopEnvOn ? "" : "disabled ") +
          "/>" +
          "<label for='shop-enabled'>Open Shop (featured shelf, Cosmetic Unlock, The Shaper joins).</label>" +
          "</div>" +
          (shopEnvOn
            ? "<p class='set-hint'>When off, the Shop tab shows COMING SOON and purchases / The Shaper joins are blocked for players (admins can still test with The Shaper set to Admin only). Set deploy env <code>SHOP_ENABLED=0</code> to hard-close regardless of this checkbox. The Shaper has its own setting below.</p>"
            : "<p class='set-hint'>Hard-closed by deploy env <code>SHOP_ENABLED=0</code>. Unset that (or set to anything but <code>0</code>) to allow this toggle.</p>") +
          "<p class='set-hint'>" +
          (shopActive
            ? "Shop is <strong>open</strong>."
            : shopEnvOn
              ? "Shop is <strong>closed</strong> (admin checkbox off)."
              : "Shop is <strong>closed</strong> (env kill switch).") +
          "</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-shop-btn'" +
          (shopEnvOn ? "" : " disabled") +
          ">Save</button>" +
          "<span id='save-shop-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Land</h2>" +
          landRadio("off", "off", "Off", "closed to everyone.") +
          landRadio("admin", "admin", "Admin only", "system admins find it under Rooms and can buy land, with real NIM. Players don't see it.") +
          landRadio("on", "public", "On", "open to everyone.") +
          "<p class='set-hint'>Counts for the Land map and for every official room that sells land. Takes effect immediately. Switching to Off or Admin only sends anyone who is no longer allowed to the Commons. Land that was bought stays, and payments under way are still handled." +
          (j.landMode
            ? " Overrides deploy env <code>LAND_ENABLED</code> (" + shaperLabel[landEnv] + ")."
            : " Not set here yet: following deploy env <code>LAND_ENABLED</code> (" + shaperLabel[landEnv] + ").") +
          " Prices, and which rooms sell land: <a href='/admin/rooms' style='color:#7ab8ff'>Rooms</a>. Late payments: <a href='/admin/land' style='color:#7ab8ff'>Land</a>.</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-land-btn'>Save</button>" +
          "<span id='save-land-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>The Shaper</h2>" +
          shaperRadio("off", "off", "Off", "closed to everyone.") +
          shaperRadio("admin", "admin", "Admin only", "system admins can enter (room code <code>SPACER</code>) and buy, even with the Shop closed. Players see it as closed.") +
          shaperRadio("on", "public", "On", "open to everyone while the Shop is open.") +
          "<p class='set-hint'>Takes effect immediately. Switching to Off or Admin only sends anyone who is no longer allowed back out of the room." +
          (shaperFromEnv
            ? " Not set here yet: following deploy env <code>SHAPER_ENABLED</code> (" + shaperLabel[shaperEnv] + ")."
            : " Overrides deploy env <code>SHAPER_ENABLED</code> (" + shaperLabel[shaperEnv] + ").") +
          "</p>" +
          "<p class='set-hint' id='shaper-status'>" +
          (shaperEff === "public"
            ? (j.shaperPublicReachable ? "The Shaper is <strong>open to everyone</strong>." : "The Shaper is <strong>on</strong> but the Shop is closed, so players can't enter.")
            : shaperEff === "admin"
              ? "The Shaper is <strong>admin only</strong>."
              : "The Shaper is <strong>off</strong>.") +
          "</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-shaper-btn'>Save</button>" +
          "<span id='save-shaper-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Public Rooms hall</h2>" +
          "<div class='set-row'>" +
          "<input type='checkbox' id='public-hall-enabled' " +
          (hallOn ? "checked " : "") +
          "/>" +
          "<label for='public-hall-enabled'>Open the Public Rooms hall (the walkable room of teleporters to player rooms).</label>" +
          "</div>" +
          "<p class='set-hint'>When off, the hall leaves the Rooms menu for everyone, its door leaves the Commons, and anyone inside is sent to the Commons. Players' own public rooms are not affected: they stay in the Public tab of the Rooms menu. The hall's layout is kept. Players already in the Commons see the door change the next time they enter.</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-hall-btn'>Save</button>" +
          "<span id='save-hall-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Holiday decorations</h2>" +
          holidayRadio("auto", "Automatic", "Christmas Dec 1 - 27, New Year Dec 28 - Jan 3 with fireworks on Dec 31 and Jan 1 (UTC). Nothing the rest of the year.") +
          holidayRadio("off", "Off", "no decorations, whatever the date.") +
          holidayRadio("christmas", "Christmas now", "show it on any date.") +
          holidayRadio("new-year", "New Year now", "show it with fireworks on any date.") +
          "<p class='set-hint'>Drawn over the trees and walls already in the Hub and the Commons. Nothing is placed or saved in the rooms, and nobody can bump into it. Players there see a change right away.</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-holiday-btn'>Save</button>" +
          "<span id='save-holiday-msg' class='ok' hidden></span>" +
          "</div></div>" +
          "<div class='set-panel'>" +
          "<h2>Mining Challenge</h2>" +
          "<div class='set-row'>" +
          "<input type='checkbox' id='mining-challenge-enabled' " +
          (miningOn ? "checked " : "") +
          "/>" +
          "<label for='mining-challenge-enabled'>Enable Mining Challenge for players (shared-address detection and challenging another wallet).</label>" +
          "</div>" +
          "<p class='set-hint'>Off by default. While off, mining continues and no new player challenge opens. Turnstile keys are still required before a challenge can open.</p>" +
          "<div class='set-row'>" +
          "<input type='checkbox' id='mining-self-check' " +
          (selfCheckOn ? "checked " : "") +
          "/>" +
          "<label for='mining-self-check'>Allow an admin to run a mining check on their own account from the in-game Admin menu.</label>" +
          "</div>" +
          "<p class='set-hint'>This does not challenge other players. An unanswered self-check closes on its own and does not become a Mining Restriction. Use it to try the captcha before enabling the player-facing check.</p>" +
          "<div class='set-actions'>" +
          "<button type='button' id='save-mining-btn'>Save</button>" +
          "<span id='save-mining-msg' class='ok' hidden></span>" +
          "</div></div>";
        var saveUsernameBtn = document.getElementById("save-username-btn");
        var cb = document.getElementById("self-username");
        var usernameMsg = document.getElementById("save-username-msg");
        if (saveUsernameBtn && cb && usernameMsg) {
          saveUsernameBtn.addEventListener("click", function () {
            saveSettings(
              token,
              { playerUsernameSelfServiceEnabled: cb.checked },
              usernameMsg
            );
          });
        }
        var saveStreamBtn = document.getElementById("save-stream-btn");
        var streamInput = document.getElementById("stream-wallets");
        var streamMsg = document.getElementById("save-stream-msg");
        if (saveStreamBtn && streamInput && streamMsg) {
          saveStreamBtn.addEventListener("click", async function () {
            var ok = await saveSettings(
              token,
              { streamObserverAddresses: streamInput.value },
              streamMsg
            );
            if (ok) {
              var rr = await fetch("/api/admin/settings", {
                headers: { authorization: "Bearer " + token },
                cache: "no-store",
              });
              if (rr.ok) {
                var jj = await rr.json();
                streamInput.value = String(jj.streamObserverAddresses || "");
              }
            }
          });
        }
        var saveTutorialBtn = document.getElementById("save-tutorial-btn");
        var tutorialCb = document.getElementById("tutorial-enabled");
        var tutorialMsg = document.getElementById("save-tutorial-msg");
        if (saveTutorialBtn && tutorialCb && tutorialMsg) {
          saveTutorialBtn.addEventListener("click", function () {
            saveSettings(
              token,
              { tutorialEnabled: tutorialCb.checked },
              tutorialMsg
            );
          });
        }
        var saveLandBtn = document.getElementById("save-land-btn");
        var landMsg = document.getElementById("save-land-msg");
        if (saveLandBtn && landMsg) {
          saveLandBtn.addEventListener("click", function () {
            var picked = document.querySelector("input[name='land-mode']:checked");
            if (picked) saveSettings(token, { landMode: picked.value }, landMsg);
          });
        }
        var saveShopBtn = document.getElementById("save-shop-btn");
        var shopCb = document.getElementById("shop-enabled");
        var shopMsg = document.getElementById("save-shop-msg");
        if (saveShopBtn && shopCb && shopMsg) {
          saveShopBtn.addEventListener("click", function () {
            saveSettings(
              token,
              { shopEnabled: shopCb.checked },
              shopMsg
            );
          });
        }
        var saveShaperBtn = document.getElementById("save-shaper-btn");
        var shaperMsg = document.getElementById("save-shaper-msg");
        if (saveShaperBtn && shaperMsg) {
          saveShaperBtn.addEventListener("click", async function () {
            var picked = document.querySelector("input[name='shaper-mode']:checked");
            if (!picked) return;
            var ok = await saveSettings(token, { shaperMode: picked.value }, shaperMsg);
            if (!ok) return;
            await load();
            var m = document.getElementById("save-shaper-msg");
            if (m) {
              m.textContent = "Saved.";
              m.className = "ok";
              m.hidden = false;
            }
          });
        }
        var saveHallBtn = document.getElementById("save-hall-btn");
        var hallCb = document.getElementById("public-hall-enabled");
        var hallMsg = document.getElementById("save-hall-msg");
        if (saveHallBtn && hallCb && hallMsg) {
          saveHallBtn.addEventListener("click", function () {
            saveSettings(token, { publicRoomsHallEnabled: hallCb.checked }, hallMsg);
          });
        }
        var saveHolidayBtn = document.getElementById("save-holiday-btn");
        var holidayMsg = document.getElementById("save-holiday-msg");
        if (saveHolidayBtn && holidayMsg) {
          saveHolidayBtn.addEventListener("click", function () {
            var picked = document.querySelector("input[name='holiday-mode']:checked");
            if (picked) saveSettings(token, { holidayMode: picked.value }, holidayMsg);
          });
        }
        var saveMiningBtn = document.getElementById("save-mining-btn");
        var miningCb = document.getElementById("mining-challenge-enabled");
        var selfCheckCb = document.getElementById("mining-self-check");
        var miningMsg = document.getElementById("save-mining-msg");
        if (saveMiningBtn && miningCb && selfCheckCb && miningMsg) {
          saveMiningBtn.addEventListener("click", function () {
            saveSettings(
              token,
              {
                miningChallengeEnabled: miningCb.checked,
                miningChallengeAdminSelfCheck: selfCheckCb.checked,
              },
              miningMsg
            );
          });
        }
      } catch (e) {
        panel.innerHTML = "<p class='err'>Network error</p>";
      }
    }
    load();
  </script>
</body>
</html>`;
}
