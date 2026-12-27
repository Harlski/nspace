import { grid, space } from "/addons/sdk/1/space.js";

const root = document.getElementById("board");
const board = grid(root);

space.start({ state: (s) => board.draw(s) });

/** Light up the whole column, because the piece falls. */
const light = (x) => {
  for (const b of root.children) b.classList.toggle("hover", b.dataset.x === x);
};
root.addEventListener("pointerover", (e) => light(e.target.dataset?.x));
root.addEventListener("pointerleave", () => light(null));
root.addEventListener("focusin", (e) => light(e.target.dataset.x));
