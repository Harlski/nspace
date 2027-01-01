/**
 * The Arcade inside a post on X, with everybody who is in it (docs/games-in-posts.md). Unlike the games beside it this
 * is the real game with a connection, as a guest has it on nimiq.space (docs/guests.md). Only what does not belong
 * in a post is different, and asks `inPost`.
 */
// In the order of `boot.ts`.
import "../nimiqStyleShell.js";
import "../ui/hudBar.css";
import "../style.css";
import "../ui/window.css";
import "./arcade.css";
import { loadClientI18n } from "../i18n/bootstrap.js";
import { openFront } from "../lobby.js";
import { enableMobileBrowserPlayLayout } from "../ui/mobileBrowserPlay.js";

/** The wheel belongs to the page of X: whoever scrolls past must not get stuck in the game. With Ctrl it zooms, as in a map, and always on the full screen. */
function leaveTheWheel(): void {
  window.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !document.fullscreenElement) e.stopImmediatePropagation();
  }, { capture: true, passive: true });
}

export async function openArcade(): Promise<void> {
  document.documentElement.classList.add("nspace-in-post");
  document.title = "Nimiq Space X Arcade";
  // Safari on iOS shows the pressed look (`:active`) only on a page that listens for touches.
  document.addEventListener("touchstart", () => {}, { passive: true });
  leaveTheWheel();
  await loadClientI18n();
  enableMobileBrowserPlayLayout();
  await openFront();
}
