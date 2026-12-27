import { space } from "/addons/sdk/1/space.js";

const HANDS = { rock: "✊", paper: "✋", scissors: "✌️" };
const list = document.getElementById("options");
const line = document.getElementById("round");
let asked = null;

space.start({ state: draw });

function draw(s) {
  const g = s.game;
  if (!g) return;
  if (list.children.length === 0) g.options.forEach(addOption);
  const mine = s.you?.choice ?? null;
  const open = g.stage === "choose" && space.myTurn;
  for (const b of list.children) {
    const name = b.dataset.option;
    b.disabled = !open;
    b.setAttribute("aria-pressed", String(name === mine));
    b.classList.toggle("p1", g.choices?.p1 === name);
    b.classList.toggle("p2", g.choices?.p2 === name);
  }
  line.textContent = text(g);
}

/** How the round ended. Whose turn it is stands in the panel around the frame. */
function text(g) {
  if (g.stage !== "reveal") return "";
  if (!g.choices.p1 && !g.choices.p2) return space.t("nobody");
  return g.roundWinner ? space.t("round", { name: space.name(g.roundWinner) }) : space.t("same");
}

function addOption(name, option) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.option = name;
  const hand = document.createElement("span");
  hand.textContent = HANDS[name];
  hand.setAttribute("aria-hidden", "true");
  b.append(hand, space.t(name));
  b.addEventListener("click", async () => {
    if (asked !== null) return;
    asked = option;
    await space.call("sealed.submit", { option });
    asked = null;
  });
  list.append(b);
}
