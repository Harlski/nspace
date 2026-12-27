/** The card that slides down from the top of the screen, stays a while and leaves by itself. */
import { t } from "@nspace/i18n";
import { memberBadgeElement } from "../game/memberBadge.js";
import type { MembershipLevel } from "./api.js";

const STAYS_MS = 20_000;
const SLIDE_MS = 350;

export type MembershipBanner = { close: () => void };

export function showMembershipBanner(
  parent: HTMLElement,
  opts: { badges: readonly MembershipLevel[]; title: string; text: string; action: string; onAction: () => void }
): MembershipBanner {
  const root = document.createElement("div");
  root.className = "membership-banner";
  root.setAttribute("role", "status");
  const badges = document.createElement("div");
  badges.className = "membership-banner__badges";
  badges.append(...opts.badges.map((l) => memberBadgeElement(l, 32)));
  const words = document.createElement("div");
  words.className = "membership-banner__words";
  const title = document.createElement("b");
  title.textContent = opts.title;
  const text = document.createElement("span");
  text.textContent = opts.text;
  words.append(title, text);
  const go = document.createElement("button");
  go.type = "button";
  go.className = "membership-banner__go";
  go.textContent = opts.action;
  const x = document.createElement("button");
  x.type = "button";
  x.className = "membership-banner__close";
  x.textContent = "×";
  x.setAttribute("aria-label", t("common.close"));
  root.append(badges, words, go, x);
  parent.append(root);

  let timer = 0;
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    window.clearTimeout(timer);
    root.classList.remove("is-in");
    window.setTimeout(() => root.remove(), SLIDE_MS);
  };
  const stay = (): void => {
    window.clearTimeout(timer);
    timer = window.setTimeout(close, STAYS_MS);
  };
  root.addEventListener("pointerdown", (e) => e.stopPropagation());
  root.addEventListener("pointerenter", () => window.clearTimeout(timer));
  root.addEventListener("pointerleave", stay);
  x.addEventListener("click", close);
  go.addEventListener("click", () => {
    close();
    opts.onAction();
  });
  // Two frames, so the browser has drawn it above the edge before it moves.
  requestAnimationFrame(() => requestAnimationFrame(() => !closed && root.classList.add("is-in")));
  stay();
  return { close };
}
