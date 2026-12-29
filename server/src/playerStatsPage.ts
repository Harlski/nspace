import type { Translator } from "@nspace/i18n";
import {
  analyticsFontLinkTags,
  analyticsPageRootCss,
} from "./mainSiteTypography.js";
import { analyticsTopbarCss, analyticsTopbarHtml } from "./analyticsTopbar.js";
import { mainSiteFaviconLinkTag, mainSiteShellCss } from "./mainSiteShell.js";
import { nimiqHexLoaderSvg } from "./nimiqHexLoaderMarkup.js";

function escHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * `GET /stats` — the signed-in player's own stats: earnings (sent + on the way),
 * a 30-day earnings chart, in-game activity with "since your last visit" deltas,
 * achievements, and a shareable card that invites friends to play.
 *
 * Data: `GET /api/me/stats` (JWT, cached 30 s server-side). Signed out, the page
 * shows the public queue summary from `GET /api/nim/payouts` and a sign-in prompt.
 * The page loads once and refreshes only when the tab becomes visible again after
 * a minute away; it does not poll.
 *
 * "Since your last visit" deltas are stored in the viewer's browser only.
 */
export function playerStatsPageHtml(translator: Translator): string {
  const locale = translator.getLocale();
  const title = translator.t("stats.title");
  const titleEsc = escHtml(title);
  const msSigningHexSpinner = JSON.stringify(nimiqHexLoaderSvg("ms-spinner"));
  return `<!DOCTYPE html>
<html lang="${escHtml(locale)}">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${titleEsc} - Nimiq Space</title>
  <meta name="description" content="Your Nimiq Space stats: NIM earned, rewards on the way, and everything you've done in the world."/>
  ${mainSiteFaviconLinkTag()}
  ${analyticsFontLinkTags()}
  <style>
    ${analyticsPageRootCss()}
    ${mainSiteShellCss()}
    ${analyticsTopbarCss()}
    ${playerStatsCss()}
  </style>
</head>
<body class="ms-site">
  ${analyticsTopbarHtml("stats")}
  <h1 class="ms-doc-title">${titleEsc}</h1>
  <p class="ms-status ms-mono" id="statusLine" aria-live="polite"></p>
  <div id="wrap"></div>
  <script>
${playerStatsSharedScript()}
${playerShareCardScript()}
${playerStatsScript(msSigningHexSpinner)}
  </script>
</body>
</html>`;
}

export function playerStatsCss(): string {
  return `
    .ps { --ps-nim: #e9b213; --ps-nim-soft: rgba(233, 178, 19, 0.16); --ps-good: #4ade80;
      --ps-pending: #7c9cc9; display: grid; gap: 14px; }
    .ps-card { background: var(--ms-surface); border: 1px solid var(--ms-border); border-radius: 12px;
      padding: 18px 20px; min-width: 0; }
    .ps-card h2 { margin: 0 0 12px; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em;
      text-transform: uppercase; color: var(--ms-muted-bright); }
    .ps-row2 { display: grid; gap: 14px; grid-template-columns: 1fr 1fr; }
    @media (max-width: 720px) { .ps-row2 { grid-template-columns: 1fr; } }

    .ps-hero { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; }
    .ps-hero__ident { width: 72px; height: 72px; flex: none; }
    .ps-hero__main { flex: 1 1 220px; min-width: 0; }
    .ps-hero__name { margin: 0; font-size: 1.45rem; font-weight: 800; color: var(--ms-text);
      overflow-wrap: anywhere; }
    .ps-hero__meta { margin: 4px 0 10px; color: var(--ms-muted-bright); font-size: 0.88rem; }
    .ps-chip { display: inline-flex; align-items: center; gap: 4px; margin: 2px 0; padding: 2px 9px; border-radius: 999px;
      background: var(--ms-accent-tint); color: var(--ms-link-hover); font-size: 0.78rem; font-weight: 700;
      margin-right: 6px; }
    .ps-chip--days { background: rgba(233, 178, 19, 0.16); color: #f3cf62; }
    .ps-chip--streak { background: rgba(251, 146, 60, 0.14); color: #fdba74; }
    .ps-xp { display: flex; align-items: center; gap: 10px; font-size: 0.8rem; color: var(--ms-muted-bright); }
    .ps-bar { position: relative; flex: 1; height: 8px; border-radius: 999px; background: var(--ms-border);
      overflow: hidden; }
    .ps-bar > span { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: var(--ms-link); }
    .ps-bar--nim > span { background: var(--ps-nim); }

    .ps-btn { appearance: none; border: 1px solid var(--ms-border-soft); background: var(--ms-surface-raised);
      color: var(--ms-text); border-radius: 8px; padding: 8px 14px; font: inherit; font-size: 0.86rem;
      font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
      text-decoration: none; }
    .ps-btn:hover { border-color: var(--ms-accent-hover-border); }
    .ps-btn--primary { background: var(--ps-nim); border-color: var(--ps-nim); color: #1b1503; }
    .ps-btn--primary:hover { filter: brightness(1.08); border-color: var(--ps-nim); }

    .ps-big { display: flex; flex-wrap: wrap; gap: 18px 32px; align-items: flex-end; margin-bottom: 14px; }
    .ps-big__label { font-size: 0.78rem; color: var(--ms-muted-bright); margin-bottom: 2px; }
    .ps-big__value { font-size: 2rem; font-weight: 800; color: var(--ps-nim); line-height: 1.1;
      font-variant-numeric: tabular-nums; }
    .ps-big__value small { font-size: 0.95rem; font-weight: 700; margin-left: 4px; color: var(--ms-muted-bright); }
    .ps-big__value--pending { color: var(--ms-text-heading); font-size: 1.4rem; }
    .ps-note { color: var(--ms-muted); font-size: 0.8rem; margin: 6px 0 0; }

    .ps-today { display: flex; align-items: center; gap: 10px; font-size: 0.82rem;
      color: var(--ms-muted-bright); margin: 4px 0 16px; }
    .ps-today b { color: var(--ms-text); font-variant-numeric: tabular-nums; }

    .ps-chart__readout { display: flex; justify-content: space-between; gap: 8px; font-size: 0.8rem;
      color: var(--ms-muted-bright); margin-bottom: 6px; min-height: 1.2em; }
    .ps-chart__readout b { color: var(--ms-text); font-variant-numeric: tabular-nums; }
    .ps-chart svg { display: block; width: 100%; height: 140px; touch-action: pan-y; }
    .ps-chart .bar { fill: var(--ps-nim); }
    .ps-chart .bar-pending { fill: url(#psHatch); }
    .ps-chart .hit { fill: transparent; cursor: pointer; }
    .ps-chart .hit:hover + .hl, .ps-chart .hl.on { fill: rgba(255, 255, 255, 0.06); }
    .ps-chart .base { stroke: var(--ms-border-soft); stroke-width: 1; }
    .ps-chart__axis { display: flex; justify-content: space-between; font-size: 0.72rem; color: var(--ms-muted);
      margin-top: 4px; }
    .ps-legend { display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 0.78rem; color: var(--ms-muted-bright);
      margin-top: 10px; }
    .ps-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px;
      vertical-align: -1px; }

    .ps-split { display: flex; height: 10px; border-radius: 999px; overflow: hidden; background: var(--ms-border);
      margin-top: 14px; }
    .ps-split > span { height: 100%; }
    .ps-split + .ps-legend b { color: var(--ms-text); font-weight: 700; }

    .ps-list { list-style: none; margin: 0; padding: 0; }
    .ps-list li { display: flex; justify-content: space-between; gap: 10px; padding: 8px 0;
      border-top: 1px solid var(--ms-border); font-size: 0.86rem; }
    .ps-list li:first-child { border-top: 0; }
    .ps-list .amt { color: var(--ps-nim); font-weight: 700; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .ps-list .sub { color: var(--ms-muted); font-size: 0.76rem; }

    .ps-tiles { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
    .ps-tile { background: var(--ms-surface-raised); border: 1px solid var(--ms-border); border-radius: 10px;
      padding: 12px 14px; min-width: 0; }
    .ps-tile__label { font-size: 0.76rem; color: var(--ms-muted-bright); display: flex; gap: 6px; align-items: center; }
    .ps-tile__value { font-size: 1.35rem; font-weight: 800; color: var(--ms-text); margin-top: 2px;
      font-variant-numeric: tabular-nums; }
    .ps-tile__delta { font-size: 0.74rem; font-weight: 700; color: var(--ps-good); margin-top: 1px; min-height: 1em; }
    .ps-tile__delta--none { color: var(--ms-muted); font-weight: 400; }
    .ps-since { font-size: 0.78rem; color: var(--ms-muted); margin: -4px 0 12px; }

    .ps-share { display: grid; gap: 14px; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); align-items: center; }
    @media (max-width: 720px) { .ps-share { grid-template-columns: 1fr; } }
    .ps-share canvas { width: 100%; height: auto; border-radius: 10px; border: 1px solid var(--ms-border);
      display: block; background: #0b1017; }
    .ps-share__actions { display: flex; flex-direction: column; gap: 8px; align-items: stretch; }
    .ps-share__actions .ps-btn { justify-content: center; }
    .ps-share__opt { font-size: 0.8rem; color: var(--ms-muted-bright); display: flex; gap: 6px; align-items: center; }
    .ps-share__msg { font-size: 0.78rem; color: var(--ps-good); min-height: 1.1em; text-align: center; }

    .ps-signed-out { text-align: center; padding: 34px 20px; }
    .ps-signed-out h2 { font-size: 1.25rem; text-transform: none; letter-spacing: 0; color: var(--ms-text); }
    .ps-signed-out p { color: var(--ms-muted-bright); margin: 0 auto 16px; max-width: 460px; }
    .ps-queue { font-size: 0.86rem; color: var(--ms-muted-bright); }
    .ps-queue b { color: var(--ms-text); }
    .ps-empty { color: var(--ms-muted); font-size: 0.86rem; margin: 0; }
  `;
}


/**
 * Shared client helpers and section renderers (hero, earnings, activity, achievements).
 * Used by `/stats` and the admin player page (`adminUserPage.ts`). Plain ES5, no backticks.
 */
export function playerStatsSharedScript(): string {
  return `
    var LUNA_PER_NIM = 100000;
    var SOURCE_META = {
      mining: { label: "Mining", color: "#e9b213" },
      goals: { label: "Goals", color: "#4ade80" },
      maze: { label: "Maze", color: "#22d3ee" },
      bonus: { label: "Bonus", color: "#60a5fa" },
      other: { label: "Other", color: "#94a3b8" }
    };
    var ACTIVITY_TILES = [
      { key: "blocksMined", label: "Blocks mined", icon: "\\u26cf\\ufe0f" },
      { key: "blocksPlaced", label: "Blocks placed", icon: "\\ud83e\\uddf1" },
      { key: "pixelsPainted", label: "Pixels painted", icon: "\\ud83c\\udfa8" },
      { key: "tilesExplored", label: "Tiles explored", icon: "\\ud83d\\udc63" },
      { key: "roomsVisited", label: "Rooms visited", icon: "\\ud83d\\udeaa" },
      { key: "roomsOwned", label: "Rooms built", icon: "\\ud83c\\udfe0" },
      { key: "matchesPlayed", label: "Matches played", icon: "\\u26bd" },
      { key: "matchesWon", label: "Matches won", icon: "\\ud83c\\udfc6" },
      { key: "goalsScored", label: "Goals scored", icon: "\\ud83e\\udd45" },
      { key: "chatMessages", label: "Chat messages", icon: "\\ud83d\\udcac" },
      { key: "billboardMinutes", label: "Billboard minutes", icon: "\\ud83d\\udcfa" }
    ];


    function esc(s) {
      return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }
    function lunaToNim(luna) {
      var n = Number(luna || 0);
      return isFinite(n) ? n / LUNA_PER_NIM : 0;
    }
    function fmtNim(nim) {
      if (!nim) return "0";
      var abs = Math.abs(nim);
      var digits = abs >= 1000 ? 0 : abs >= 10 ? 1 : abs >= 1 ? 2 : 4;
      return nim.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits });
    }
    function fmtInt(n) {
      return Number(n || 0).toLocaleString("en-US");
    }
    function fmtCompact(n) {
      n = Number(n || 0);
      if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\\.0$/, "") + "M";
      if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1).replace(/\\.0$/, "") + "k";
      return fmtInt(n);
    }
    var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function fmtDay(isoDay) {
      var p = String(isoDay || "").split("-");
      if (p.length !== 3) return isoDay;
      return MONTHS[Number(p[1]) - 1] + " " + Number(p[2]);
    }
    function fmtDate(ms) {
      if (!ms) return "";
      var d = new Date(ms);
      return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
    }
    function fmtAgo(ms) {
      if (!ms) return "";
      var s = Math.max(0, (Date.now() - ms) / 1000);
      if (s < 90) return "just now";
      if (s < 3600) return Math.round(s / 60) + " min ago";
      if (s < 86400) return Math.round(s / 3600) + " h ago";
      var d = Math.round(s / 86400);
      return d === 1 ? "yesterday" : d + " days ago";
    }
    function fmtDuration(ms) {
      if (ms == null) return "-";
      var s = ms / 1000;
      if (s < 60) return s.toFixed(1) + "s";
      var m = Math.floor(s / 60);
      return m + "m " + Math.round(s - m * 60) + "s";
    }
    function txHex(h) {
      var x = String(h || "").trim().toLowerCase();
      return /^[0-9a-f]{64}$/.test(x) ? x : "";
    }


    function activityValues(s) {
      var v = {};
      for (var i = 0; i < ACTIVITY_TILES.length; i++) v[ACTIVITY_TILES[i].key] = Number(s.activity[ACTIVITY_TILES[i].key] || 0);
      v.points = s.level.points;
      v.earnedLuna = Number((s.earnings && s.earnings.totalLuna) || 0);
      v.achievements = s.achievements.completed;
      return v;
    }
    /** Returns the stored baseline (or null) and rolls it forward when it is old enough. */

    /* ---------- Sections (shared by /stats and the admin player page) ---------- */
    /** opts: { admin: bool, heroActionHtml: string, heroMetaExtraHtml: string, base: lastVisit|null } */
    /** Only grows: a missed day takes nothing away. */
    function daysHereText(s) {
      return s.daysHere + (s.daysHere === 1 ? " day here" : " days here");
    }
    function psHeroHtml(s, opts) {
      var lv = s.level;
      return (
        "<section class='ps-card ps-card--hero'><div class='ps-hero'>" +
        (s.identicon ? "<img class='ps-hero__ident' src='" + esc(s.identicon) + "' alt=''/>" : "") +
        "<div class='ps-hero__main'>" +
        "<p class='ps-hero__name'>" + esc(s.displayName || "Player") + "</p>" +
        "<p class='ps-hero__meta'>" +
        "<span class='ps-chip'>Level " + lv.level + "</span>" +
        (s.daysHere > 0 ? "<span class='ps-chip ps-chip--days'>" + daysHereText(s) + "</span>" : "") +
        (s.streakDays > 1 ? "<span class='ps-chip ps-chip--streak'>\\ud83d\\udd25 " + s.streakDays + " days in a row</span>" : "") +
        (s.bestStreakDays > 1 && s.bestStreakDays > s.streakDays ? "<span class='ps-chip'>Longest " + s.bestStreakDays + " in a row</span>" : "") +
        (opts.heroMetaExtraHtml || "") +
        (s.memberSince ? "Playing since " + esc(fmtDate(s.memberSince)) : "") +
        "</p>" +
        "<div class='ps-xp'><div class='ps-bar' role='progressbar' aria-valuemin='0' aria-valuemax='" + lv.perLevel +
        "' aria-valuenow='" + lv.intoLevel + "' aria-label='Progress to next level'><span style='width:" +
        Math.round((lv.intoLevel / lv.perLevel) * 100) + "%'></span></div>" +
        "<span>" + lv.intoLevel + " / " + lv.perLevel + " pts to Level " + (lv.level + 1) + "</span></div>" +
        "</div>" +
        (opts.heroActionHtml || "") +
        "</div></section>"
      );
    }

    function psEarningsHtml(s, opts) {
      var e = s.earnings;
      var who = opts.admin ? "their" : "your";
      var html = "<section class='ps-card' aria-labelledby='psEarnH'><h2 id='psEarnH'>Earnings</h2>";
      if (!e) {
        return html + "<p class='ps-empty'>Earnings are unavailable right now (payout service not reachable). In-game stats are below.</p></section>";
      }
      html +=
        "<div class='ps-big'>" +
        "<div><div class='ps-big__label'>Total earned</div><div class='ps-big__value'>" + fmtNim(lunaToNim(e.totalLuna)) + "<small>NIM</small></div></div>" +
        "<div><div class='ps-big__label'>On the way</div><div class='ps-big__value ps-big__value--pending'>" +
        fmtNim(lunaToNim(e.pending.luna)) + "<small>NIM</small></div></div>" +
        "<div><div class='ps-big__label'>Rewards received</div><div class='ps-big__value ps-big__value--pending'>" +
        fmtInt(e.rewardCount) + "</div></div>" +
        "</div>";
      if (e.pending.count > 0) {
        html += "<p class='ps-note'>" + fmtInt(e.pending.count) + " reward" + (e.pending.count === 1 ? " is" : "s are") +
          " queued and will be sent to " + who + " wallet automatically" +
          (e.pending.oldestAt ? " (oldest earned " + esc(fmtAgo(e.pending.oldestAt)) + ")" : "") + ".</p>";
      }
      if (opts.admin && e.pending.heldCount > 0) {
        html += "<p class='ps-note ps-note--admin'>" + fmtInt(e.pending.heldCount) + " more held by the mining restriction (not shown to the player).</p>";
      }
      if (s.today.allowanceLuna) {
        var spent = lunaToNim(s.today.earnedLuna), cap = lunaToNim(s.today.allowanceLuna);
        html += "<div class='ps-today'><span>Today</span><div class='ps-bar ps-bar--nim'><span style='width:" +
          Math.min(100, Math.round((spent / cap) * 100)) + "%'></span></div><span><b>" + fmtNim(spent) + "</b> / " +
          fmtNim(cap) + " NIM daily limit</span></div>";
      } else {
        html += "<div class='ps-today'><span>Today: <b>" + fmtNim(lunaToNim(s.today.earnedLuna)) +
          " NIM</b> earned &middot; no daily limit at this level</span></div>";
      }
      return html + renderChart(e) + renderSources(e) + "</section>";
    }

    function psActivityHtml(s, opts) {
      var cur = activityValues(s);
      var base = opts.base || null;
      var since = opts.admin
        ? "Lifetime totals."
        : base
          ? "Green numbers show what changed since " + esc(fmtAgo(base.at)) + "."
          : "Come back later to see what changed since this visit.";
      var html = "<section class='ps-card' aria-labelledby='psActH'><h2 id='psActH'>" + (opts.admin ? "Activity" : "Your activity") +
        "</h2><p class='ps-since'>" + since + "</p><div class='ps-tiles'>";
      for (var i = 0; i < ACTIVITY_TILES.length; i++) {
        var t = ACTIVITY_TILES[i];
        html += tile(t.icon, t.label, fmtCompact(cur[t.key]), base ? cur[t.key] - Number(base.v[t.key] || 0) : null);
      }
      if (s.activity.mazeBestMs != null) html += tile("\\ud83c\\udf00", "Best maze time", fmtDuration(s.activity.mazeBestMs), null);
      return html + "</div></section>";
    }

    function psAchievementsAndPayoutsHtml(s, opts) {
      var e = s.earnings, ach = s.achievements, lv = s.level;
      var html = "<div class='ps-row2'><section class='ps-card' aria-labelledby='psAchH'><h2 id='psAchH'>Achievements</h2>" +
        "<div class='ps-big'><div><div class='ps-big__value ps-big__value--pending'>" + ach.completed + " <small>of " + ach.total + "</small></div></div>" +
        "<div><div class='ps-big__value ps-big__value--pending'>" + fmtInt(lv.points) + " <small>pts</small></div></div></div>" +
        "<div class='ps-bar'><span style='width:" + Math.round((ach.completed / Math.max(1, ach.total)) * 100) + "%'></span></div>";
      if (ach.recent.length) {
        html += "<ul class='ps-list' style='margin-top:10px'>";
        for (var a = 0; a < ach.recent.length; a++) {
          var r = ach.recent[a];
          html += "<li><span>" + esc(r.title) + "<div class='sub'>" + esc(fmtAgo(Date.parse(r.completedAt))) + "</div></span><span class='sub'>+" + r.points + " pts</span></li>";
        }
        html += "</ul>";
      } else {
        html += "<p class='ps-note'>" + (opts.admin ? "No achievements yet." : "Play to unlock your first achievement.") + "</p>";
      }
      html += "</section><section class='ps-card' aria-labelledby='psSentH'><h2 id='psSentH'>Recent payouts</h2>";
      if (e && e.recent.length) {
        html += "<ul class='ps-list'>";
        for (var p = 0; p < e.recent.length; p++) {
          var rs = e.recent[p], hx = txHex(rs.txHash);
          var src = SOURCE_META[rs.source] || SOURCE_META.other;
          html += "<li><span>" + esc(fmtAgo(rs.sentAt)) + "<div class='sub'>" + esc(src.label) +
            (hx ? " &middot; <a class='ms-link-expl' rel='noopener noreferrer' target='_blank' href='https://nimiq.watch/#" + hx + "'>View transaction</a>" : "") +
            "</div></span><span class='amt'>+" + fmtNim(lunaToNim(rs.amountLuna)) + " NIM</span></li>";
        }
        html += "</ul>";
      } else {
        html += "<p class='ps-empty'>" + (opts.admin ? "No payouts sent yet." : "No payouts yet. Mine blocks or score goals in-game to earn NIM.") + "</p>";
      }
      return html + "</section></div>";
    }

    function tile(icon, label, value, delta) {
      var d = "";
      if (delta != null) {
        d = delta > 0
          ? "<div class='ps-tile__delta'>+" + fmtCompact(delta) + "</div>"
          : "<div class='ps-tile__delta ps-tile__delta--none'>&nbsp;</div>";
      }
      return "<div class='ps-tile'><div class='ps-tile__label'><span aria-hidden='true'>" + icon + "</span>" + esc(label) +
        "</div><div class='ps-tile__value'>" + esc(value) + "</div>" + d + "</div>";
    }

    function renderChart(e) {
      var days = e.daily || [];
      var n = days.length;
      if (!n) return "";
      var pendLuna = Number(e.pending.luna || 0);
      var max = 0, sum = 0;
      for (var i = 0; i < n; i++) {
        var v = Number(days[i].luna) + (i === n - 1 ? pendLuna : 0);
        if (v > max) max = v;
        sum += Number(days[i].luna);
      }
      var W = 600, H = 140, gap = 3, bw = (W - gap * (n - 1)) / n;
      var svg = "<svg viewBox='0 0 " + W + " " + H + "' preserveAspectRatio='none' role='img' aria-label='NIM earned per day, last 30 days'>" +
        "<defs><pattern id='psHatch' width='6' height='6' patternUnits='userSpaceOnUse' patternTransform='rotate(45)'>" +
        "<rect width='6' height='6' fill='rgba(233,178,19,0.18)'/><rect width='2.5' height='6' fill='rgba(233,178,19,0.65)'/></pattern></defs>";
      for (var j = 0; j < n; j++) {
        var x = j * (bw + gap);
        var sent = Number(days[j].luna);
        var pend = j === n - 1 ? pendLuna : 0;
        var hs = max ? (sent / max) * (H - 6) : 0;
        var hp = max ? (pend / max) * (H - 6) : 0;
        svg += "<rect class='hit' data-i='" + j + "' x='" + x + "' y='0' width='" + (bw + gap) + "' height='" + H + "'/>" +
          "<rect class='hl' x='" + x + "' y='0' width='" + bw + "' height='" + H + "' fill='transparent'/>";
        if (hs > 0) svg += "<rect class='bar' x='" + x + "' y='" + (H - hs) + "' width='" + bw + "' height='" + Math.max(1.5, hs) + "' rx='1.5'/>";
        if (hp > 0) svg += "<rect class='bar-pending' x='" + x + "' y='" + (H - hs - hp) + "' width='" + bw + "' height='" + Math.max(1.5, hp) + "' rx='1.5'/>";
      }
      svg += "<line class='base' x1='0' x2='" + W + "' y1='" + (H - 0.5) + "' y2='" + (H - 0.5) + "'/></svg>";
      var defaultReadout = "<span>Last 30 days</span><span><b>" + fmtNim(lunaToNim(sum)) + " NIM</b> sent</span>";
      return "<div class='ps-chart' id='psChart' data-default=\\"" + esc(defaultReadout) + "\\">" +
        "<div class='ps-chart__readout' id='psReadout'>" + defaultReadout + "</div>" + svg +
        "<div class='ps-chart__axis'><span>" + esc(fmtDay(days[0].day)) + "</span><span>" + esc(fmtDay(days[Math.floor(n / 2)].day)) +
        "</span><span>Today</span></div>" +
        "<div class='ps-legend'><span><i style='background:#e9b213'></i>Sent</span>" +
        (pendLuna > 0 ? "<span><i style='background:repeating-linear-gradient(45deg,rgba(233,178,19,.65) 0 2px,rgba(233,178,19,.18) 2px 5px)'></i>On the way</span>" : "") +
        "</div></div>";
    }

    function wireChart(e) {
      var chart = document.getElementById("psChart");
      if (!chart || !e) return;
      var readout = document.getElementById("psReadout");
      var days = e.daily;
      var pendLuna = Number(e.pending.luna || 0);
      var hls = chart.querySelectorAll(".hl");
      function show(i) {
        for (var k = 0; k < hls.length; k++) hls[k].classList.toggle("on", k === i);
        var d = days[i];
        var isToday = i === days.length - 1;
        var txt = "<span>" + esc(isToday ? "Today" : fmtDay(d.day)) + "</span><span><b>" + fmtNim(lunaToNim(d.luna)) + " NIM</b> sent";
        if (isToday && pendLuna > 0) txt += " &middot; " + fmtNim(lunaToNim(pendLuna)) + " on the way";
        readout.innerHTML = txt + "</span>";
      }
      function reset() {
        for (var k = 0; k < hls.length; k++) hls[k].classList.remove("on");
        readout.innerHTML = chart.getAttribute("data-default");
      }
      var hits = chart.querySelectorAll(".hit");
      for (var h = 0; h < hits.length; h++) {
        hits[h].addEventListener("pointerenter", function (ev) { show(Number(ev.target.getAttribute("data-i"))); });
        hits[h].addEventListener("click", function (ev) { show(Number(ev.target.getAttribute("data-i"))); });
      }
      chart.querySelector("svg").addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse") reset(); });
    }

    function renderSources(e) {
      var src = e.bySource || [];
      var total = 0;
      for (var i = 0; i < src.length; i++) total += Number(src[i].luna);
      if (!total) return "";
      var bar = "<div class='ps-split' role='img' aria-label='Where your NIM came from'>", legend = "<div class='ps-legend'>";
      for (var j = 0; j < src.length; j++) {
        var m = SOURCE_META[src[j].source] || SOURCE_META.other;
        var pct = (Number(src[j].luna) / total) * 100;
        bar += "<span style='width:" + pct.toFixed(2) + "%;background:" + m.color + "'></span>";
        legend += "<span><i style='background:" + m.color + "'></i>" + esc(m.label) + " <b>" + Math.round(pct) + "%</b></span>";
      }
      return bar + "</div>" + legend + "</div>";
    }

  `;
}

/** Share card section (canvas card, share, X, copy, download). Needs `playerStatsSharedScript`. Used by `/stats` and the admin player page. */
export function playerShareCardScript(): string {
  return `
    /* ---------- Share card ---------- */
    var cardIdentImg = null;
    var showNimOnCard = true;

    /** opts: { admin: bool }. Admin cards are about someone else, so the invite text names the player. */
    function psShareHtml(opts) {
      return "<section class='ps-card' id='psShare' aria-labelledby='psShareH'><h2 id='psShareH'>" + (opts.admin ? "Share player card" : "Share &amp; invite friends") + "</h2>" +
        "<div class='ps-share'><canvas id='psCard' width='1200' height='630' aria-label='" + (opts.admin ? "Shareable stats card for this player" : "Your shareable stats card") + "'></canvas>" +
        "<div class='ps-share__actions'>" +
        "<button type='button' class='ps-btn ps-btn--primary' id='psShareBtn'>Share card</button>" +
        "<a class='ps-btn' id='psXBtn' target='_blank' rel='noopener noreferrer'>Post on X</a>" +
        "<button type='button' class='ps-btn' id='psCopyBtn'>Copy invite text</button>" +
        "<button type='button' class='ps-btn' id='psDlBtn'>Download image</button>" +
        "<label class='ps-share__opt'><input type='checkbox' id='psShowNim'" + (showNimOnCard ? " checked" : "") + "/> Show NIM earned on the card</label>" +
        "<div class='ps-share__msg' id='psShareMsg' aria-live='polite'></div>" +
        "</div></div></section>";
    }
    function inviteUrl() {
      return location.origin + "/";
    }
    function inviteText(s, opts) {
      var parts = [];
      var nim = s.earnings ? lunaToNim(s.earnings.totalLuna) : 0;
      if (showNimOnCard && nim > 0) parts.push((opts.admin ? "earned " : "I've earned ") + fmtNim(nim) + " NIM");
      parts.push((opts.admin ? "reached Level " : "I'm Level ") + s.level.level);
      var a = s.activity;
      if (a.blocksMined > 0) parts.push("mined " + fmtCompact(a.blocksMined) + " blocks");
      else if (a.pixelsPainted > 0) parts.push("painted " + fmtCompact(a.pixelsPainted) + " pixels");
      var lead = parts.length > 2 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts.join(" and ");
      if (opts.admin) lead = String(s.displayName || "This player") + " has " + lead;
      return lead + " in Nimiq Space, a free multiplayer world where you earn NIM by playing. Come hang out:";
    }
    function roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function drawCard(s) {
      var c = document.getElementById("psCard");
      if (!c) return;
      var ctx = c.getContext("2d");
      var W = c.width, H = c.height;
      var bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#101a2b");
      bg.addColorStop(1, "#0a0f17");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      // Isometric tile motif
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.strokeStyle = "#e9b213";
      ctx.lineWidth = 2;
      for (var gx = -2; gx < 14; gx++) {
        for (var gy = 0; gy < 10; gy++) {
          var cx = 760 + gx * 70 - gy * 70 + (gy % 2) * 0, cy = -40 + gx * 35 + gy * 35;
          if (cx < 640 || cx > W + 80) continue;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 35); ctx.lineTo(cx + 70, cy); ctx.lineTo(cx, cy + 35); ctx.lineTo(cx - 70, cy); ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();

      var font = "Mulish, Muli, -apple-system, 'Segoe UI', Roboto, sans-serif";
      ctx.fillStyle = "#e9b213";
      ctx.font = "800 30px " + font;
      ctx.fillText("NIMIQ", 72, 92);
      var nw = ctx.measureText("NIMIQ ").width;
      ctx.fillStyle = "#c8d4e4";
      ctx.fillText("SPACE", 72 + nw, 92);

      if (cardIdentImg && cardIdentImg.complete && cardIdentImg.naturalWidth) {
        ctx.drawImage(cardIdentImg, 72, 136, 132, 132);
      }
      ctx.fillStyle = "#e6edf3";
      ctx.font = "800 54px " + font;
      var name = String(s.displayName || "Player");
      while (ctx.measureText(name).width > 520 && name.length > 4) name = name.slice(0, -2);
      if (name !== String(s.displayName || "Player")) name += "\\u2026";
      ctx.fillText(name, 230, 196);
      ctx.font = "700 28px " + font;
      ctx.fillStyle = "#9fb0c7";
      var sub = "Level " + s.level.level + (s.daysHere > 0 ? "  \\u00b7  " + daysHereText(s) : "") + (s.streakDays > 1 ? "  \\u00b7  " + s.streakDays + " in a row" : "");
      ctx.fillText(sub, 232, 244);

      // Headline stat
      var nim = s.earnings ? lunaToNim(s.earnings.totalLuna) : 0;
      var a = s.activity;
      var headLabel, headValue;
      if (showNimOnCard && nim > 0) { headLabel = "NIM EARNED BY PLAYING"; headValue = fmtNim(nim); }
      else { headLabel = "ACHIEVEMENT POINTS"; headValue = fmtInt(s.level.points); }
      ctx.fillStyle = "#9fb0c7";
      ctx.font = "700 22px " + font;
      ctx.fillText(headLabel, 72, 340);
      ctx.fillStyle = "#e9b213";
      ctx.font = "800 92px " + font;
      ctx.fillText(headValue, 68, 428);

      // Three supporting stats
      var picks = [
        ["Blocks mined", a.blocksMined], ["Pixels painted", a.pixelsPainted], ["Tiles explored", a.tilesExplored],
        ["Rooms visited", a.roomsVisited], ["Goals scored", a.goalsScored], ["Blocks placed", a.blocksPlaced],
        ["Achievements", s.achievements.completed]
      ].filter(function (p) { return p[1] > 0; }).slice(0, 3);
      for (var i = 0; i < picks.length; i++) {
        var x = 72 + i * 250, y = 478;
        roundRect(ctx, x, y, 230, 92, 14);
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        ctx.fill();
        ctx.fillStyle = "#e6edf3";
        ctx.font = "800 36px " + font;
        ctx.fillText(fmtCompact(picks[i][1]), x + 20, y + 46);
        ctx.fillStyle = "#9fb0c7";
        ctx.font = "600 19px " + font;
        ctx.fillText(String(picks[i][0]), x + 20, y + 76);
      }

      // Call to action
      roundRect(ctx, 860, 500, 268, 70, 35);
      ctx.fillStyle = "#e9b213";
      ctx.fill();
      ctx.fillStyle = "#1b1503";
      ctx.font = "800 26px " + font;
      var cta = "Play free \\u2192";
      ctx.fillText(cta, 994 - ctx.measureText(cta).width / 2, 544);
      ctx.fillStyle = "#c8d4e4";
      ctx.font = "700 24px " + font;
      var host = location.host || "nimiq.space";
      ctx.fillText(host, 994 - ctx.measureText(host).width / 2, 476);
    }
    function cardBlob() {
      return new Promise(function (resolve) {
        var c = document.getElementById("psCard");
        if (!c || !c.toBlob) { resolve(null); return; }
        try { c.toBlob(function (b) { resolve(b); }, "image/png"); } catch (e) { resolve(null); }
      });
    }
    function flash(msg) {
      var el = document.getElementById("psShareMsg");
      if (!el) return;
      el.textContent = msg;
      setTimeout(function () { if (el.textContent === msg) el.textContent = ""; }, 2600);
    }
    function wireShare(s, opts) {
      function refreshX() {
        var x = document.getElementById("psXBtn");
        if (x) x.href = "https://x.com/intent/tweet?text=" + encodeURIComponent(inviteText(s, opts)) + "&url=" + encodeURIComponent(inviteUrl());
      }
      var redraw = function () { drawCard(s); refreshX(); };
      if (s.identicon) {
        cardIdentImg = new Image();
        cardIdentImg.onload = redraw;
        cardIdentImg.src = s.identicon;
      }
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(redraw);
      redraw();

      document.getElementById("psShowNim").addEventListener("change", function (ev) {
        showNimOnCard = !!ev.target.checked;
        redraw();
      });
      document.getElementById("psCopyBtn").addEventListener("click", function () {
        var text = inviteText(s, opts) + " " + inviteUrl();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { flash("Copied. Paste it anywhere."); }, function () { flash(text); });
        } else {
          flash(text);
        }
      });
      document.getElementById("psDlBtn").addEventListener("click", async function () {
        var b = await cardBlob();
        if (!b) { flash("Could not create the image."); return; }
        var url = URL.createObjectURL(b);
        var link = document.createElement("a");
        link.href = url;
        link.download = "nimiq-space-stats.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      });
      document.getElementById("psShareBtn").addEventListener("click", async function () {
        var text = inviteText(s, opts);
        var url = inviteUrl();
        var b = await cardBlob();
        var file = null;
        try { if (b) file = new File([b], "nimiq-space-stats.png", { type: "image/png" }); } catch (e) { file = null; }
        try {
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], text: text + " " + url });
            return;
          }
          if (navigator.share) {
            await navigator.share({ text: text, url: url });
            return;
          }
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
        window.open(document.getElementById("psXBtn").href, "_blank", "noopener");
      });
    }
  `;
}

/** Inline script for `/stats` only (sign-in, last-visit baseline). */
function playerStatsScript(msSigningHexSpinner: string): string {
  return `
    var MS_SIGNING_HEX_SPINNER = ${msSigningHexSpinner};
    var AUTH_KEYS = ["nspace_analytics_auth_token", "nspace_pending_payouts_token"];
    var AUTH_ADDR_KEY = "nspace_analytics_auth_addr";
    var LAST_VISIT_KEY_PREFIX = "nspace_stats_last_visit:";
    /** Keep the "since your last visit" baseline for at least this long, so reloads keep showing deltas. */
    var LAST_VISIT_MIN_AGE_MS = 6 * 60 * 60 * 1000;

    var lastStats = null;
    var lastLoadAt = 0;

    function readAuthToken() {
      if (typeof window.__nsHydrateMainSiteAuth === "function") window.__nsHydrateMainSiteAuth();
      for (var i = 0; i < AUTH_KEYS.length; i++) {
        var t = sessionStorage.getItem(AUTH_KEYS[i]);
        if (t) return t;
      }
      return "";
    }
    function writeAuthToken(token) {
      for (var j = 0; j < AUTH_KEYS.length; j++) sessionStorage.setItem(AUTH_KEYS[j], token);
      var addr = sessionStorage.getItem(AUTH_ADDR_KEY) || "";
      if (typeof window.__nsSaveMainSiteAuth === "function") window.__nsSaveMainSiteAuth(token, addr);
    }
    function clearAuthSession() {
      if (typeof window.__nsClearMainSiteAuth === "function") {
        window.__nsClearMainSiteAuth();
      } else {
        for (var k = 0; k < AUTH_KEYS.length; k++) sessionStorage.removeItem(AUTH_KEYS[k]);
        sessionStorage.removeItem(AUTH_ADDR_KEY);
      }
    }
    function safeStorageGet(key) {
      try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function safeStorageSet(key, value) {
      try { localStorage.setItem(key, value); } catch (e) { /* private mode */ }
    }


    /* ---------- Sign-in (shared main-site flow) ---------- */
    var signingDotsTimer = null;
    function stopSigningDots() {
      if (signingDotsTimer) { clearInterval(signingDotsTimer); signingDotsTimer = null; }
    }
    function isSigningUserCancelledError(e) {
      var m = String((e && e.message) || e || "").toLowerCase();
      return ["connection was closed", "user closed", "user denied", "rejected", "aborted", "cancelled", "canceled"]
        .some(function (w) { return m.indexOf(w) !== -1; });
    }
    async function runLogin() {
      var statusLine = document.getElementById("statusLine");
      var wrap = document.getElementById("wrap");
      statusLine.textContent = "";
      wrap.innerHTML =
        "<div class='ps-card ps-signed-out'><div class='ms-wallet-signing ms-wallet-signing--column' role='status'>" +
        MS_SIGNING_HEX_SPINNER +
        "<p class='ms-signing-in-line'><span class='ms-signing-static'>Signing in</span>" +
        "<span class='ms-signing-dots-live' aria-hidden='true'>.</span></p></div></div>";
      var dots = wrap.querySelector(".ms-signing-dots-live");
      var states = [".", "..", "...", "."], si = 0;
      stopSigningDots();
      signingDotsTimer = setInterval(function () { si = (si + 1) % states.length; if (dots) dots.textContent = states[si]; }, 400);
      try {
        var extraTpAck = undefined, verified = null, lastPayload = null;
        while (true) {
          var nonceResp = await fetch("/api/auth/nonce");
          if (!nonceResp.ok) throw new Error("nonce_failed");
          var nonce = String((await nonceResp.json()).nonce || "");
          lastPayload = await window.__nsMainSiteSignLoginPayload(nonce, "Login:v1:" + nonce);
          var verifyResp = await window.nspacePostAuthVerify(
            window.nspaceTermsPrivacyVerifyPayload(lastPayload, extraTpAck)
          );
          if (verifyResp.ok) {
            window.nspaceTermsPrivacyPersistLocal();
            verified = await verifyResp.json();
            break;
          }
          var errBody = await verifyResp.json().catch(function () { return {}; });
          if (verifyResp.status === 403 &&
              (errBody.error === "terms_privacy_ack_required" || errBody.error === "legal_consent_required")) {
            await window.nspaceShowTermsPrivacyAckBarrier();
            extraTpAck = window.NSPACE_TERMS_PRIVACY_DOCS_VERSION;
            continue;
          }
          throw new Error(String(errBody.error || "verify_failed"));
        }
        var token = String(verified.token || "");
        if (!token) throw new Error("missing_token");
        var addr = String(verified.address || (lastPayload && lastPayload.signer) || "");
        if (addr) sessionStorage.setItem(AUTH_ADDR_KEY, addr);
        writeAuthToken(token);
        stopSigningDots();
        location.reload();
      } catch (e) {
        stopSigningDots();
        if (isSigningUserCancelledError(e)) {
          void loadSignedOut();
        } else {
          wrap.innerHTML = "";
          statusLine.innerHTML = "<span class='ms-err'>" + esc(String((e && e.message) || e)) + "</span>";
        }
      }
    }
    window.__nsMainSiteLoginClick = function () { void runLogin(); };

    /* ---------- Signed out ---------- */
    async function loadSignedOut() {
      var wrap = document.getElementById("wrap");
      var queueHtml = "";
      try {
        var r = await fetch("/api/nim/payouts", { cache: "no-store" });
        if (r.ok) {
          var d = await r.json();
          var p = Number(d.pendingTotal || 0), t = Number(d.processedToday || 0);
          queueHtml =
            "<p class='ps-queue'><b>" + fmtInt(p) + "</b> reward" + (p === 1 ? "" : "s") +
            " on the way to players &middot; <b>" + fmtInt(t) + "</b> sent today</p>";
        }
      } catch (e) { /* summary is optional */ }
      wrap.innerHTML =
        "<div class='ps'><div class='ps-card ps-signed-out'>" +
        "<h2>See what you've earned</h2>" +
        "<p>Sign in with your Nimiq wallet to see your NIM earnings, rewards on the way, and everything you've done in Nimiq Space.</p>" +
        "<p><button type='button' class='ps-btn ps-btn--primary' id='psSignIn'>Sign in with Nimiq</button></p>" +
        queueHtml +
        "</div></div>";
      document.getElementById("psSignIn").addEventListener("click", function () { void runLogin(); });
    }

    /* ---------- "Since your last visit" (browser-only) ---------- */
    function takeLastVisitBaseline(s) {
      var key = LAST_VISIT_KEY_PREFIX + String(s.wallet).replace(/ /g, "").toUpperCase();
      var prev = null;
      try { prev = JSON.parse(safeStorageGet(key) || "null"); } catch (e) { prev = null; }
      var now = Date.now();
      if (!prev || !prev.at || now - prev.at >= LAST_VISIT_MIN_AGE_MS) {
        safeStorageSet(key, JSON.stringify({ at: now, v: activityValues(s) }));
      }
      return prev && prev.v ? prev : null;
    }


    /* ---------- Render ---------- */
    function renderStats(s) {
      lastStats = s;
      var opts = {
        admin: false,
        base: takeLastVisitBaseline(s),
        heroActionHtml: "<a class='ps-btn ps-btn--primary' href='#psShare'>Share &amp; invite</a>"
      };
      var html = "<div class='ps'>" +
        psHeroHtml(s, opts) +
        psEarningsHtml(s, opts) +
        psActivityHtml(s, opts) +
        psAchievementsAndPayoutsHtml(s, opts) +
        psShareHtml(opts);
      html += "</div>";
      document.getElementById("wrap").innerHTML = html;
      wireChart(s.earnings);
      wireShare(s, opts);
    }

    /* ---------- Load ---------- */
    async function load() {
      var statusLine = document.getElementById("statusLine");
      var token = readAuthToken();
      if (!token) { await loadSignedOut(); return; }
      try {
        var r = await fetch("/api/me/stats", { headers: { authorization: "Bearer " + token } });
        if (r.status === 401) {
          clearAuthSession();
          await loadSignedOut();
          return;
        }
        if (!r.ok) throw new Error("HTTP " + r.status);
        lastLoadAt = Date.now();
        statusLine.textContent = "";
        renderStats(await r.json());
      } catch (e) {
        statusLine.innerHTML = "<span class='ms-err'>Could not load your stats: " + esc(String((e && e.message) || e)) + "</span>";
      }
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && lastStats && Date.now() - lastLoadAt > 60000) void load();
    });
    load();
  `;
}
