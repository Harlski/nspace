/**
 * The newer tabs of `/admin/replay`: new players, Automation Review and Moments, the box to ask
 * the AI about many visits, and saved filters. Pasted into the page's own script, whose helpers
 * (`state`, `turn`, `admApi`, `fail`, `num`, `lasted`, …) they use.
 */
export function replayTabsCss(): string {
  return `
    .rp-way { padding: 0.35rem 0.9rem 0.9rem; display: grid; gap: 0.15rem; }
    .rp-step { display: grid; grid-template-columns: 9.5rem minmax(0, 1fr) 8.5rem; align-items: center; gap: 0.7rem; padding: 0.3rem 0; font-size: 0.84rem; color: #d8e2f0; }
    .rp-step i { display: block; height: 14px; min-width: 2px; border-radius: 0 4px 4px 0; background: #5aa0ff; }
    .rp-step b { font-variant-numeric: tabular-nums; }
    .rp-step small { color: #8b9cb3; font-size: 0.76rem; }
    @media (max-width: 640px) { .rp-step { grid-template-columns: 6.5rem minmax(0, 1fr) 4.5rem; } .rp-step small { display: block; } }
    .rp-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0 0 0.75rem; }
    .rp-chip { display: inline-flex; align-items: center; border: 1px solid #2f3e55; border-radius: 999px; background: #1a2434; overflow: hidden; }
    .rp-chip button { border: 0; background: none; color: #d5e0ee; font: inherit; font-size: 0.8rem; padding: 0.3rem 0.2rem 0.3rem 0.75rem; cursor: pointer; }
    .rp-chip button + button { padding: 0.3rem 0.65rem 0.3rem 0.35rem; color: #8b9cb3; }
    .rp-chip button:hover { color: #fff; }
    @media (pointer: coarse) {
      .rp-chip button, .rp-chip button + button { min-width: 2.6rem; min-height: 2.6rem; }
      .rp-link { min-height: 2.6rem; padding-inline: 0.5rem; }
      details.adm-card > summary { padding-block: 1rem; }
    }
    .rp-limits small { color: #8b9cb3; }
    .rp-link { border: 0; background: none; padding: 0.3rem 0.2rem; color: var(--ms-link, #79b8ff); font: inherit; font-size: 0.8rem; font-weight: 600; cursor: pointer; }
    .rp-ai { padding: 0.2rem 0.9rem 0.9rem; font-size: 0.86rem; font-weight: 400; line-height: 1.5; color: #d8e2f0; overflow-wrap: anywhere; }
    .ms-site .rp-ai :is(p, li) { font-weight: 400; }
    .rp-ai li span { margin-left: 0.4rem; color: #8b9cb3; }
    .rp-ai p { margin: 0.4rem 0; }
    .rp-ai ul { margin: 0.4rem 0; padding-left: 1.1rem; }
    .rp-ai li { margin: 0.25rem 0; }
    .rp-ai a { color: var(--ms-link, #79b8ff); }
    .rp-clue small { display: block; color: #8b9cb3; font-size: 0.72rem; font-weight: 400; white-space: nowrap; }
    @media (max-width: 640px) { .rp-clue small { white-space: normal; } }
    .rp-over { color: #fcd34d; font-weight: 600; }
    .rp-more td { background: #101823; }
    .rp-more td > div { position: sticky; left: 0.9rem; width: 100%; max-width: calc(100vw - 4.6rem); }
    .rp-actions a.adm-btn { display: inline-flex; align-items: center; box-sizing: border-box; text-decoration: none; }
    .rp-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .rp-limits { display: grid; grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr)); gap: 0.6rem; padding: 0.2rem 0.9rem 0.9rem; font-size: 0.8rem; color: #b8c5d9; }
    .rp-limits label { display: flex; flex-direction: column; gap: 0.25rem; }
    .rp-limits .adm-input[type="number"] { width: 100%; text-align: left; }
    details.adm-card > summary { padding: 0.7rem 0.9rem; cursor: pointer; font-size: 0.84rem; font-weight: 600; color: #d8e2f0; }
  `;
}

export function replayTabsHtml(): string {
  return `
    <div class="rp-chips" id="saved" hidden></div>
    <form class="adm-bar" id="ask" hidden>
      <input class="adm-input adm-input--grow" id="question" maxlength="400" placeholder="Ask the AI about these visits, such as: why do phone players leave early?" aria-label="Question about these visits" autocomplete="off"/>
      <button class="adm-btn" type="submit">Ask</button>
    </form>
    <p class="adm-hint rp-note" id="aiNote" hidden></p>
    <section class="adm-card" id="answer" hidden></section>`;
}

export function replayTabsClientJs(): string {
  return `
  var AI_WHY = {
    ai_off: "AI review is off. An admin can turn it on in <a href='/admin/settings'>Settings</a>.",
    ai_no_key: "AI review is on, but the server has no <code>ANTHROPIC_API_KEY</code>.",
    ai_daily_limit: "The AI has answered as often as it may today.",
    ai_busy: "The AI service is busy. Try again in a minute.",
    ai_refused: "The AI service did not want to answer this.",
    ai_failed: "The AI service did not answer. Try again.",
    question_required: "Write a question first.",
    no_visits_match: "No visits match, so there is nothing to ask about.",
    not_enough_mined: "This player mined too little to say anything.",
  };
  function aiWhy(out) { return AI_WHY[out.body.error] || esc(admError(out)); }
  var aiState = null;
  async function loadAi() {
    if (aiState === null) {
      var out = await admApi("/api/admin/replay/ai");
      if (!out.ok) return;
      aiState = out.body.state;
    }
    var here = state.view === "visits" || state.view === "first";
    $("ask").hidden = !here || aiState !== "ready";
    $("aiNote").hidden = aiState === "ready" || (!here && state.view !== "auto");
    $("aiNote").innerHTML = AI_WHY["ai_" + aiState] || "";
  }
  /** What the answer belongs to. Another list needs another answer. */
  function askedFor() { return JSON.stringify([state.view, state.from, state.to, state.player, state.room, state.device, state.snag, state.idle]); }
  var answerFor = "";
  function visitLinks(ids, visits) {
    return ids.map(function (id) {
      var v = visits[id];
      return v ? "<a href='" + esc(visitHref(v)) + "'>" + esc(v.player.displayName) + "</a>" : "";
    }).filter(Boolean).join(", ");
  }
  function linkIds(text, visits) {
    return esc(text).replace(/\\bV\\d+\\b/g, function (id) { return visitLinks([id], visits) || id; });
  }
  $("ask").addEventListener("submit", async function (e) {
    e.preventDefault();
    var question = $("question").value.trim();
    if (!question) return;
    var box = $("answer"), button = this.querySelector("button");
    var asked = answerFor = askedFor();
    var q = new URLSearchParams({ from: state.from, to: state.to });
    ["player", "room", "device", "snag"].forEach(function (f) { if (state[f] && (state.view === "visits" || f === "device")) q.set(f, state[f]); });
    if (state.idle && state.view === "visits") q.set("idle", "1");
    if (state.view === "first") q.set("new", "1");
    button.disabled = true;
    box.hidden = false;
    box.innerHTML = "<p class='adm-empty'>Reading the visits. This can take a minute…</p>";
    var out = await admApi("/api/admin/replay/ai/ask?" + q, "POST", { question: question });
    button.disabled = false;
    if (answerFor !== asked) return;
    var b = out.body;
    box.innerHTML = out.ok
      ? "<h2>" + esc(question) + "</h2><div class='rp-ai'><p>" + linkIds(b.answer, b.visits) + "</p>" +
        (b.findings.length ? "<ul>" + b.findings.map(function (f) {
          var links = visitLinks(f.visits, b.visits);
          return "<li>" + linkIds(f.what, b.visits) + (links ? " <span>Watch:</span> " + links : "") + "</li>";
        }).join("") + "</ul>" : "") +
        (b.notInData ? "<p class='adm-hint'>Not in the data: " + esc(b.notInData) + "</p>" : "") +
        "<p class='adm-hint'>Written by an AI from the logs. Watch a visit before you act on it.</p></div>"
      : "<p class='adm-empty'>" + aiWhy(out) + "</p>";
  });

  var saved = null;
  function filterQuery() {
    var q = new URLSearchParams();
    FIELDS.forEach(function (f) { if (state[f] && !(f === "sort" && state[f] === "recent")) q.set(f, state[f]); });
    if (state.idle) q.set("idle", "1");
    return q.toString();
  }
  async function drawSaved() {
    var box = $("saved");
    if (state.view !== "visits") { box.hidden = true; return; }
    if (saved === null) {
      var out = await admApi("/api/admin/replay/filters");
      if (!out.ok) return;
      saved = out.body.filters;
    }
    var now = filterQuery();
    var isNew = now && !saved.some(function (f) { return f.query === now; });
    box.innerHTML = saved.map(function (f) {
      return "<span class='rp-chip'><button type='button' data-use='" + esc(f.query) + "'>" + esc(f.name) + "</button><button type='button' data-drop='" + esc(f.id) + "' aria-label='Delete the filter " + esc(f.name) + "'>×</button></span>";
    }).join("") + (isNew ? "<button type='button' class='rp-link' data-save>Save this filter</button>" : "");
    box.hidden = !box.innerHTML || state.view !== "visits";
  }
  $("saved").addEventListener("click", async function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    var out;
    if (b.dataset.use !== undefined) {
      var q = new URLSearchParams(b.dataset.use), patch = { idle: q.get("idle") === "1" };
      FIELDS.forEach(function (f) { patch[f] = q.get(f) || ""; });
      if (!patch.sort) patch.sort = "recent";
      change(patch);
      return;
    }
    if (b.dataset.drop) {
      if (!confirm("Delete this filter?")) return;
      out = await admApi("/api/admin/replay/filters/" + b.dataset.drop, "DELETE");
    } else {
      var name = (prompt("Name of this filter") || "").trim();
      if (!name) return;
      out = await admApi("/api/admin/replay/filters", "POST", { name: name, query: filterQuery() });
    }
    if (!out.ok) { admToast(admError(out), true); return; }
    saved = out.body.filters;
    void drawSaved();
  });

  function whoHtml(address, player) {
    return address.indexOf("guest:") === 0 ? esc(player.displayName)
      : admIdentImg(address) + adminPlayerLinkHtml({ wallet: address, username: player.username, displayName: player.displayName });
  }

  var STEP_NAMES = { arrive: "Signed in", walk: "Walked", mine: "Started mining", nim: "Got their first NIM" };
  function stepRow(name, n, of, small) {
    return "<div class='rp-step'><span>" + name + "</span><i style='width:" + (of ? n / of * 100 : 0) + "%'></i><span><b>" + num(n) + "</b> <small>" + percent(n, of) + (small ? ", " + small : "") + "</small></span></div>";
  }
  async function showFirst(mine) {
    var q = new URLSearchParams({ from: state.from, to: state.to });
    ["device", "stop"].forEach(function (f) { if (state[f]) q.set(f, state[f]); });
    var out = await admApi("/api/admin/replay/first-steps?" + q);
    if (mine !== turn) return;
    if (!out.ok) { fail(out); return; }
    var b = out.body, s = b.steps;
    function after(step) { return step.typicalMs === null ? "" : "after " + lasted(step.typicalMs); }
    $("stats").innerHTML = "";
    $("list").innerHTML = !b.players ? "<p class='adm-empty'>Nobody new on these days</p>"
      : "<h2>First ten minutes of " + plural(b.players, "new player") + "</h2><div class='rp-way'>" +
        stepRow("Signed in", b.players, b.players) + stepRow("Walked", s.walk.players, b.players, after(s.walk)) +
        stepRow("Started mining", s.mine.players, b.players, after(s.mine)) + stepRow("Got NIM", s.nim.players, b.players, after(s.nim)) +
        stepRow("Wrote something", s.talk.players, b.players, after(s.talk)) + stepRow("Came back later", b.cameBack, b.players) + "</div>" +
        "<div class='adm-head'><h2>Their visits</h2><div class='adm-seg' id='stops'>" + ["", "arrive", "walk", "mine", "nim"].map(function (k) {
          return "<button type='button' data-stop='" + k + "' aria-pressed='" + (state.stop === k) + "'>" + (k === "" ? "All" : k === "arrive" ? "Did not walk" : k === "walk" ? "Only walked" : k === "mine" ? "Mined, no NIM" : "Got NIM") + "<b>" + num(k === "" ? b.players : b.stops[k]) + "</b></button>";
        }).join("") + "</div></div>" +
        (b.visits.length ? "<div class='adm-scroll'><table class='adm-table'><thead><tr><th>Player</th><th>Started</th><th class='rp-num'>Active</th><th class='adm-hide-sm'>Got to</th><th class='adm-hide-sm'>Did</th><th class='adm-hide-sm'>Device</th><th>Snags</th><th></th></tr></thead><tbody>" +
          b.visits.map(function (v) {
            return "<tr data-href='" + esc(visitHref(v)) + "'><td class='adm-nowrap'>" + whoHtml(v.address, v.player) + "</td><td class='adm-nowrap adm-dim'>" + admDate(v.startedAt) + "</td><td class='adm-nowrap rp-num'>" + lasted(v.activeMs) +
              "</td><td class='adm-hide-sm adm-dim'>" + STEP_NAMES[v.stop] + (v.cameBack ? " <span class='adm-badge adm-badge--green'>came back</span>" : "") + "</td><td class='adm-hide-sm adm-dim'>" + didHtml(v) + "</td><td class='adm-hide-sm adm-dim'>" + esc(v.device || "-") +
              "</td><td>" + snagHtml(v) + "</td><td><a class='rp-watch' href='" + esc(visitHref(v)) + "'>Watch</a></td></tr>" +
              alsoRow("data-href='" + esc(visitHref(v)) + "'", [STEP_NAMES[v.stop], v.cameBack ? "came back" : "", didHtml(v), esc(v.device || "")]);
          }).join("") + "</tbody></table></div>" : "<p class='adm-empty'>Nobody stopped there</p>");
    $("note").textContent = "New means that the wallet never signed in before the chosen days. Guests are left out, because they are somebody new every time. Times are for the typical player who got there." + (b.total > b.visits.length ? " The list shows the newest " + num(b.visits.length) + "." : "");
    admLoadIdenticons($("list"));
  }
  $("list").addEventListener("click", function (e) {
    var b = e.target.closest("[data-stop]");
    if (b) change({ stop: b.dataset.stop });
  });

  var CLUES = {
    steady: { name: "Pause", ask: "Pauses alike: at most this % spread", get: function (p) { return p.steady === null ? null : p.steady * 100; }, below: true,
      show: function (p) { return (p.pauseMs / 1000).toFixed(1) + "s ± " + Math.round(p.steady * 100) + "%"; }, title: "Typical pause between getting a block and walking on, and how much it varies. Little spread means always the same rhythm." },
    route: { name: "Same route", ask: "Same next block: at least this %", get: function (p) { return p.route * 100; },
      show: function (p) { return Math.round(p.route * 100) + "%"; }, title: "How often a block was followed by the block that usually follows it" },
    longest: { name: "Longest", ask: "Play without a break: at least these hours", get: function (p) { return p.longest / 3600000; },
      show: function (p) { return lasted(p.longest); }, title: "Longest play without a five-minute break" },
    still: { name: "Mouse still", ask: "Mouse still: at least this %", get: function (p) { return p.still === null ? null : p.still * 100; },
      show: function (p) { return Math.round(p.still * 100) + "%"; }, title: "Blocks mined on a desktop without the mouse having moved to them" },
    silent: { name: "No page", ask: "Blocks without a game page: at least", get: function (p) { return p.silent; },
      show: function (p) { return num(p.silent); }, title: "Blocks mined while the game page sent nothing at all, which a real page always does" },
  };
  /** On a phone these are on the line below the row. */
  var BELOW = ["longest", "still", "silent"];
  var review = null;
  var openRow = "";
  var aiSaid = {};
  function over(k, p) {
    var limit = review.limits[k], v = CLUES[k].get(p);
    return limit !== undefined && v !== null && (CLUES[k].below ? v <= limit : v >= limit);
  }
  function clueCell(k, p) {
    var hidden = BELOW.indexOf(k) >= 0 ? " adm-hide-sm" : "";
    if (CLUES[k].get(p) === null || (k === "silent" && !review.traceDays)) return "<td class='rp-num adm-dim" + hidden + "'>-</td>";
    var ahead = p.ahead[k];
    return "<td class='rp-num rp-clue" + hidden + "'><span class='" + (over(k, p) ? "rp-over" : "") + "'>" + CLUES[k].show(p) + "</span>" +
      (ahead === undefined || ahead < 0.5 ? "" : "<small>" + (ahead < 1 ? "more than " + Math.floor(ahead * 100) + "%" : "the most") + "</small>") + "</td>";
  }
  function badges(p) {
    return (p.restricted ? " <span class='adm-badge'>restricted</span>" : "") + (p.challenged ? " <span class='adm-badge adm-badge--blue'>challenged</span>" : "") +
      (p.decision ? " <span class='adm-badge " + (p.decision.verdict === "person" ? "adm-badge--green'>a person" : "adm-badge--amber'>watching") + "</span>" : "");
  }
  function moreRow(p) {
    var said = aiSaid[p.address];
    var d = p.decision;
    return "<tr class='rp-more'><td colspan='8'><div><div class='rp-actions'>" +
      "<a class='adm-btn adm-btn--quiet' href='/replay.html?" + esc(new URLSearchParams({ player: p.address, at: p.longestFrom })) + "'>Watch the longest play</a>" +
      "<button type='button' class='adm-btn adm-btn--quiet' data-visits>All visits</button>" +
      (p.restricted || p.challenged ? "" : "<button type='button' class='adm-btn' data-challenge>Open Mining Challenge</button>") +
      (aiState === "ready" ? "<button type='button' class='adm-btn adm-btn--quiet' data-ask>Ask the AI</button>" : "") + "</div>" +
      (said ? "<div class='rp-ai' style='padding:0.5rem 0 0'>" + said + "</div>" : "") +
      "<div class='rp-actions' style='margin-top:0.6rem'><input class='adm-input adm-input--grow' data-note maxlength='500' placeholder='Note for other admins' aria-label='Note' value='" + esc(d ? d.note : "") + "'/>" +
      "<button type='button' class='adm-btn adm-btn--quiet' data-verdict='person'>A person</button><button type='button' class='adm-btn adm-btn--quiet' data-verdict='watch'>Keep watching</button>" +
      (d ? "<button type='button' class='rp-link' data-verdict=''>Take back</button>" : "") + "</div>" +
      (d ? "<p class='adm-hint' style='margin-top:0.4rem'>" + esc(d.byName) + ", " + admDate(d.at) + "</p>" : "") + "</div></td></tr>";
  }
  function drawReview() {
    var players = review.players;
    var open = $("list").querySelector("details");
    var wasOpen = open && open.open;
    $("list").innerHTML = (players.length
      ? "<div class='adm-scroll'><table class='adm-table'><thead><tr><th>Player</th><th class='rp-num'>Mined</th>" + Object.keys(CLUES).map(function (k) {
          return "<th class='rp-num" + (BELOW.indexOf(k) >= 0 ? " adm-hide-sm" : "") + "' title='" + esc(CLUES[k].title) + "'>" + CLUES[k].name + "</th>";
        }).join("") + "<th></th></tr></thead><tbody>" + players.map(function (p) {
          return "<tr data-player='" + esc(p.address) + "' data-href='#'><td class='adm-nowrap'>" + whoHtml(p.address, p.player) + badges(p) + "</td><td class='rp-num'>" + num(p.mined) + "</td>" +
            Object.keys(CLUES).map(function (k) { return clueCell(k, p); }).join("") + "<td><button type='button' class='rp-link' aria-expanded='" + (openRow === p.address) + "'>" + (openRow === p.address ? "Close" : "Look") + "</button></td></tr>" +
            alsoRow("data-player='" + esc(p.address) + "' data-href='#'", BELOW.map(function (k) {
              return CLUES[k].get(p) === null || (k === "silent" && !review.traceDays) ? "" : CLUES[k].name + ": <span class='" + (over(k, p) ? "rp-over" : "") + "'>" + CLUES[k].show(p) + "</span>";
            })) + (openRow === p.address ? moreRow(p) : "");
        }).join("") + "</tbody></table></div>"
      : "<p class='adm-empty'>Nobody mined enough on these days to compare</p>") +
      "<details class='adm-card' style='border-width:1px 0 0;border-radius:0;margin:0'" + (wasOpen ? " open" : "") + "><summary>Our limits</summary><form class='rp-limits' id='limits'>" +
      Object.keys(CLUES).map(function (k) { return "<label>" + CLUES[k].ask + "<input class='adm-input' type='number' step='any' min='0' name='" + k + "' value='" + (review.limits[k] === undefined ? "" : review.limits[k]) + "'/><small>" + CLUES[k].name + ": " + esc(CLUES[k].title) + "</small></label>"; }).join("") +
      "<label>Compare players with at least this many blocks<input class='adm-input' type='number' min='1' name='minMined' value='" + (review.limits.minMined === undefined ? "" : review.limits.minMined) + "'/></label>" +
      "<label>&nbsp;<button class='adm-btn' type='submit'>Save</button></label></form><p class='adm-hint' style='padding:0 0.9rem 0.9rem'>A value past its limit turns yellow. Nothing else happens. Limits stay on this server and are not in the public code.</p></details>";
    admLoadIdenticons($("list"));
  }
  async function showAuto(mine) {
    var out = await admApi("/api/admin/replay/automation?" + new URLSearchParams({ from: state.from, to: state.to }));
    if (mine !== turn) return;
    if (!out.ok) { fail(out); return; }
    review = out.body;
    $("stats").innerHTML = "";
    $("note").textContent = plural(review.compared, "player") + " of " + num(review.miners) + " who mined did it often enough to compare. The most unusual come first. “More than 96%” means more unusual than 96% of the others. These are clues, not proof: a careful or very dedicated person can look the same. Watch the replay, then open a Mining Challenge if you are not sure. Nobody is restricted from here." +
      (review.traceDays ? "" : " Mouse clues need Pointer Trails, which are off in Settings or do not go back that far.");
    drawReview();
  }
  function reviewed(address) { return review.players.find(function (p) { return p.address === address; }); }
  $("list").addEventListener("click", async function (e) {
    if (state.view !== "auto" || !review) return;
    var more = e.target.closest(".rp-more"), b = e.target.closest("button");
    var tr = e.target.closest("tr[data-player]");
    if (tr && !e.target.closest("a")) {
      openRow = openRow === tr.dataset.player ? "" : tr.dataset.player;
      drawReview();
      return;
    }
    if (!more || !b) return;
    var p = reviewed(openRow), out;
    if (b.dataset.visits !== undefined) { change({ view: "visits", player: p.address, room: "", device: "", snag: "" }); return; }
    b.disabled = true;
    if (b.dataset.challenge !== undefined) {
      if (!confirm("Ask " + p.player.displayName + " to prove they are a person? They cannot mine until they do.")) { b.disabled = false; return; }
      out = await admApi("/api/mining-challenge/open", "POST", { target: p.address });
      if (out.ok) { p.challenged = true; admToast("Mining Challenge opened"); }
    } else if (b.dataset.ask !== undefined) {
      b.textContent = "Asking…";
      out = await admApi("/api/admin/replay/ai/automation", "POST", { player: p.address, from: state.from, to: state.to });
      aiSaid[p.address] = out.ok
        ? "<p><b>" + ({ program: "Looks more like a program", person: "Looks more like a person", unclear: "Unclear" })[out.body.leaning] + ".</b> " + esc(out.body.why) + "</p><ul>" +
          out.body.points.map(function (x) { return "<li>" + (x.speaksFor === "program" ? "For a program: " : "For a person: ") + esc(x.what) + "</li>"; }).join("") + "</ul><p>" + esc(out.body.check) + "</p>"
        : "<p>" + aiWhy(out) + "</p>";
      out = { ok: true };
    } else {
      out = await admApi("/api/admin/replay/automation/decision", "PUT", { player: p.address, verdict: b.dataset.verdict || null, note: more.querySelector("[data-note]").value });
      if (out.ok) p.decision = out.body.decision;
    }
    if (!out.ok) admToast(admError(out), true);
    if (state.view === "auto") drawReview();
  });
  $("list").addEventListener("submit", async function (e) {
    if (e.target.id !== "limits") return;
    e.preventDefault();
    var body = {};
    new FormData(e.target).forEach(function (v, k) { body[k] = v; });
    var out = await admApi("/api/admin/replay/automation/limits", "PUT", body);
    if (!out.ok) { admToast(admError(out), true); return; }
    admToast("Saved");
    void show();
  });

  var KINDS = { race: "Race for a block", crowd: "Full room", chat: "Lively chat", goal: "Goal", celebration: "Achievement", party: "Party item", first_nim: "First NIM" };
  function watchHref(i) {
    var q = new URLSearchParams({ watch: i.roomId, t0: Math.round(i.t0), t1: Math.round(i.t1), title: KINDS[i.kind] });
    if (i.address) q.set("who", i.address);
    return "/replay.html?" + q;
  }
  function ideaMore(i) {
    return i.kind === "race" || i.kind === "crowd" ? plural(i.n, "player") : i.kind === "chat" ? plural(i.n, "line") : i.who ? esc(i.who.displayName) : "";
  }
  function momentRow(m) {
    var href = esc("/replay.html?moment=" + m.id);
    return "<tr data-href='" + href + "'><td><b>" + esc(m.title) + "</b>" + (m.note ? "<br/><span class='adm-dim'>" + esc(m.note) + "</span>" : "") + "</td><td class='adm-dim'>" + esc(m.roomName) + "</td><td class='adm-nowrap adm-dim'>" + admDate(m.t0) +
      "</td><td class='adm-nowrap rp-num'>" + lasted(m.t1 - m.t0) + "</td><td class='adm-hide-sm adm-dim'>" + (m.who ? esc(m.who.displayName) + (m.who.inVideos ? " <span class='adm-badge adm-badge--green'>name may show</span>" : "") : "-") +
      (m.recorded ? "" : " <span class='adm-badge' title='The room was not recorded then, so no Clip can be made of it'>no recording</span>") + "</td><td class='adm-nowrap'><a class='rp-watch' href='" + href + "'>Watch</a> <button type='button' class='rp-link' data-delete='" + m.id + "'>Delete</button></td></tr>" +
      alsoRow("data-href='" + href + "'", [m.who ? esc(m.who.displayName) + (m.who.inVideos ? " (name may show)" : "") : "", m.recorded ? "" : "no recording, so no Clip"]);
  }
  async function showMoments(mine) {
    var out = await admApi("/api/admin/replay/moments");
    if (mine !== turn) return;
    if (!out.ok) { fail(out); return; }
    $("stats").innerHTML = "";
    $("list").innerHTML = "<h2>Saved</h2>" + (out.body.moments.length
      ? "<div class='adm-scroll'><table class='adm-table'><thead><tr><th>Moment</th><th>Room</th><th>When</th><th class='rp-num'>Length</th><th class='adm-hide-sm'>Who</th><th></th></tr></thead><tbody>" + out.body.moments.map(momentRow).join("") + "</tbody></table></div>"
      : "<p class='adm-empty'>None yet. Press “Mark this moment” while you watch a visit.</p>") + "<h2>Worth a look on these days</h2><div id='ideas'><p class='adm-empty'>Looking through the recordings…</p></div>";
    $("note").textContent = "A saved Moment keeps its part of the Room Recording until you delete it. From there you can make a Clip. Ideas come from plain rules, so watch them before you use them.";
    out = await admApi("/api/admin/replay/moment-ideas?" + new URLSearchParams({ from: state.from, to: state.to }));
    if (mine !== turn) return;
    var b = out.body;
    $("ideas").innerHTML = !out.ok ? "<p class='adm-empty'>" + (b.error === "analytics_service_unavailable" ? "The Analytics Service is not running" : esc(admError(out))) + "</p>"
      : !b.recordings ? "<p class='adm-empty'>No rooms were recorded on these days. Room Recording can be turned on in <a class='rp-watch' href='/admin/settings'>Settings</a>.</p>"
      : !b.ideas.length ? "<p class='adm-empty'>Nothing stood out</p>"
      : "<div class='adm-scroll'><table class='adm-table'><tbody>" + b.ideas.map(function (i) {
          var href = esc(watchHref(i));
          return "<tr data-href='" + href + "'><td><b>" + KINDS[i.kind] + "</b></td><td class='adm-dim'>" + ideaMore(i) + "</td><td class='adm-dim'>" + esc(roomLabel(b.roomNames, i.roomId)) + "</td><td class='adm-nowrap adm-dim'>" + admDate(i.t0) + "</td><td><a class='rp-watch' href='" + href + "'>Watch</a></td></tr>";
        }).join("") + "</tbody></table></div>" + (b.looked < b.recordings ? "<p class='adm-hint' style='padding:0.6rem 0.9rem'>Only the " + num(b.looked) + " busiest of " + num(b.recordings) + " recordings were looked at.</p>" : "");
  }
  $("list").addEventListener("click", async function (e) {
    var b = e.target.closest("[data-delete]");
    if (!b || !confirm("Delete this Moment and its recording?")) return;
    var out = await admApi("/api/admin/replay/moments/" + b.dataset.delete, "DELETE");
    if (!out.ok) { admToast(admError(out), true); return; }
    void show();
  });
  `;
}
