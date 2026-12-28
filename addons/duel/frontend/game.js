import { space } from "/addons/sdk/1/space.js";

const REFS = ["p1", "p2"];
const list = document.getElementById("options");
const line = document.getElementById("line");
const find = (ref, part) => document.querySelector(`.${part}.${ref}`);
/** What each half showed last, so that an animation starts only when that changes. */
const drawn = {};
let asked = false;

space.start({ state: draw });

function draw(s) {
  const g = s.game;
  if (!g) return;
  if (list.children.length === 0) g.options.forEach((name, option) => addOption(name, option, g.energy.costs[name] ?? 0));
  // Nothing to choose any more. Hearts and the last choices stay.
  list.hidden = s.phase === "result";
  const open = g.stage === "choose" && space.myTurn;
  const mine = s.you?.choice ?? null;
  for (const b of list.children) {
    const name = b.dataset.option;
    b.disabled = !open || (g.energy.costs[name] ?? 0) > g.energy.left[space.me];
    b.setAttribute("aria-pressed", String(name === mine));
  }
  for (const ref of REFS) {
    const side = find(ref, "side");
    pips(side.children[0], "heart", g.hearts.each, g.hearts.left[ref]);
    pips(side.children[1], "spark", g.energy.most, g.energy.left[ref]);
    drawHand(ref, g, g.choices ? g.choices[ref] : ref === space.me ? mine : null);
  }
  line.textContent = g.stage === "reveal" ? text(g) : "";
}

/** The choice of a player. Before both are shown: closed, or your own for you. */
function drawHand(ref, g, name) {
  const e = find(ref, "hand");
  const state = g.stage === "reveal" ? (!g.roundWinner ? "even" : g.roundWinner === ref ? "won" : "lost") : g.chosen.includes(ref) ? "ready" : "";
  const now = `${g.turn} ${state} ${name}`;
  if (drawn[ref] === now) return;
  drawn[ref] = now;
  e.className = `hand ${ref} ${state}`;
  e.replaceChildren(...(name ? [icon(name)] : []));
}

function pips(root, name, most, left) {
  while (root.children.length < most) root.append(icon(name));
  [...root.children].forEach((e, i) => e.classList.toggle("off", i >= left));
}

/** What happened, in words that say why. Who won the round comes from the server. */
function text(g) {
  const { p1, p2 } = g.choices;
  if (!g.roundWinner) return space.t([p1, p2].includes("strike") && [p1, p2].includes("block") ? "blocked" : "nobody");
  const loser = g.roundWinner === "p1" ? "p2" : "p1";
  if (!g.choices[loser]) return space.t("slow", { name: space.name(loser) });
  if (g.choices[loser] === "smash") return space.t("faster");
  if (g.choices[loser] === "block") return space.t("broken");
  return space.t("hit", { name: space.name(loser) });
}

function icon(name) {
  const e = document.createElement("img");
  e.src = `${name}.png`;
  e.alt = "";
  return e;
}

function addOption(name, option, cost) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.option = name;
  const words = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = space.t(name);
  for (let i = 0; i < cost; i++) title.append(icon("spark"));
  const hint = document.createElement("small");
  hint.textContent = space.t(`${name}-hint`);
  words.append(title, hint);
  b.append(icon(name), words);
  b.addEventListener("click", async () => {
    if (asked) return;
    asked = true;
    await space.call("sealed.submit", { option });
    asked = false;
  });
  list.append(b);
}
