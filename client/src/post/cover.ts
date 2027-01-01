/** The picture that they have pressed in the post (`play.html`): it lies over the Arcade until that is there. */

/** It stays no longer than this, whatever happens to the room. */
const COVER_MS = 9000;
const THERE = ".main-menu--scene, .main-menu__notice:not([hidden])";

export function coverUntilThere(): void {
  const cover = document.getElementById("post-cover");
  if (!cover) return;
  cover.classList.remove("is-gone");
  const until = performance.now() + COVER_MS;
  const look = setInterval(() => {
    if (performance.now() < until && !document.querySelector(THERE)) return;
    clearInterval(look);
    cover.classList.add("is-gone");
  }, 60);
}
