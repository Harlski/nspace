import { grid, space } from "/addons/sdk/1/space.js";

const root = document.getElementById("board");
const board = grid(root);

space.start({
  state(s) {
    board.draw(s);
    const { from, last } = s.game ?? {};
    if (!last) return;
    // How far the piece came, for the animation.
    root.style.setProperty("--dx", from.x - last.x);
    root.style.setProperty("--dy", from.y - last.y);
  },
});
