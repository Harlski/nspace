/**
 * Around a game in the app of X on a phone. X opens the page in a window of its own there and lays the post over the
 * lower part of it. It can be pulled down, but not away, and it would do the same to Nimiq Space. So `play.html` has the
 * game in a frame above it, and this is what stands below the frame: the way to the full site, in a browser of their own.
 */
import { t } from "@nspace/i18n";
import { button, el } from "../connected/coursesDom.js";
import style from "./around.css?inline";
import { OUT } from "./inPost.js";

const SITE = "/";
const TRIED_MS = 3000;
const OUTWARD = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16L17 7M9 7h8v8"/></svg>';
const TALLER = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v16M6.5 9.5L12 4l5.5 5.5M6.5 14.5L12 20l5.5-5.5"/></svg>';
const DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M5.5 13l6.5 6.5 6.5-6.5"/></svg>';

/** Some apps open the browser when a page asks for it. Where this one does not, nothing happens: it asks in a frame that nobody sees. */
function askForBrowser(): void {
  const site = location.host + SITE;
  const frame = el("iframe", "");
  frame.hidden = true;
  frame.src = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
    ? `x-safari-https://${site}`
    : `intent://${site}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
  document.body.append(frame);
  setTimeout(() => frame.remove(), TRIED_MS);
}

export function around(): void {
  const here = location.pathname + location.search;
  const site = button("site", "around-site", t("post.site"), () => show(true));
  site.insertAdjacentHTML("beforeend", OUTWARD);

  // The app does not tell the page when somebody pulls the post down. This lies below the post until then, so whoever
  // can press it has pulled it down.
  const bigger = button("bigger", "around-bigger", t("post.bigger"), () => {
    document.documentElement.classList.add("is-pulled");
    bigger.remove();
  });
  bigger.insertAdjacentHTML("afterbegin", TALLER);

  const says = el("p", "", t("post.siteHow"));
  says.insertAdjacentHTML("beforeend", DOWN);
  const how = el("div", "around-how", says);
  how.setAttribute("role", "dialog");
  how.hidden = true;
  how.addEventListener("click", () => show(false));

  /** What X opens in the browser is the address of this page, so as long as they read how it is done that is the site. */
  function show(open: boolean): void {
    if (open === !how.hidden) return;
    how.hidden = !open;
    site.hidden = open;
    history.replaceState(history.state, "", open ? SITE : here);
    if (open) askForBrowser();
  }
  document.addEventListener("visibilitychange", () => document.hidden && show(false));
  window.addEventListener("message", (e) => e.origin === location.origin && e.data === OUT && show(true));
  // X goes through the page and moves what it finds near the bottom. It does not look into here.
  const inside = el("div", "").attachShadow({ mode: "open" });
  inside.append(el("style", "", style), site, bigger, how);
  document.body.append(inside.host);
}
