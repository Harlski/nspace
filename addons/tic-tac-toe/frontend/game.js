import { grid, space } from "/addons/sdk/1/space.js";

const board = grid(document.getElementById("board"));

space.start({ state: (s) => board.draw(s) });
