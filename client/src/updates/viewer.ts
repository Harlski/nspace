/** Shows the cards of one release: as a splash after login, from the forum's Updates tab, or on /patchnotes. */
import "../ui/window.css";
import "./updates.css";
import { getSharedTranslator, t } from "@nspace/i18n";
import type { ReleaseTopic } from "../forum/api.js";
import { cardFeedbackRow, type CardFeedback } from "../forum/cards.js";
import { gameWindow } from "../ui/window.js";
import { isOverview, updateSummary, type GameUpdate } from "./collect.js";
import { markUpdateSeen, turnSplashOff } from "./seen.js";

const SWIPE_PX = 45;

export function updateDate(u: GameUpdate): string {
  if (!u.date) return "";
  const at = new Date(`${u.date}T12:00:00Z`);
  return Number.isNaN(at.getTime())
    ? ""
    : at.toLocaleDateString(getSharedTranslator().getLocale(), { day: "numeric", month: "short", year: "numeric" });
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  if (e instanceof HTMLButtonElement) e.type = "button";
  return e;
}

let closeOpen: (() => void) | null = null;

export function openUpdate(
  update: GameUpdate,
  o: {
    parent: HTMLElement;
    splash?: boolean;
    start?: number;
    /** On a page outside the game: what is behind it is dimmed. */
    dim?: boolean;
    /** Lets players react to each card and comment on it. */
    feedback?: CardFeedback;
  }
): void {
  closeOpen?.();
  const { cards } = update;
  let at = 0;

  const { root, head, body, foot, pages } = gameWindow({
    parent: o.parent,
    id: "game-update",
    className: `gu${o.dim ? " gu--dim" : ""}${o.splash ? " gu--splash" : ""}`,
    onClose: () => close(),
  });
  head.title.append(t("updates.whatsNew", { version: update.version }), " ", el("small", "gu__date", updateDate(update)));

  const img = el("img", "gu__card");
  img.width = 1600;
  img.height = 900;
  img.draggable = false;
  const caption = el("div", "gu__caption");
  caption.setAttribute("aria-live", "polite");

  const talk = el("div", "gu__talk");
  talk.hidden = !o.feedback;
  let topic: ReleaseTopic | null = null;
  body.append(img, caption, talk);

  // The cards are the pages of this window.
  const pager = el("div", "pages gu__pager");
  const step = (path: string, label: string, by: number): HTMLButtonElement => {
    const b = el("button", "pages__btn");
    b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
    b.setAttribute("aria-label", label);
    b.addEventListener("click", () => show(at + by));
    return b;
  };
  const prev = step("M15 5l-7 7 7 7", t("updates.previous"), -1);
  const next = step("M9 5l7 7-7 7", t("updates.next"), 1);
  const count = el("span", "pages__label");
  pager.append(prev, count, next);
  pager.hidden = cards.length < 2;
  foot.append(pager);

  let never: HTMLInputElement | null = null;
  if (o.splash) {
    const label = el("label", "gu__never");
    never = el("input", "");
    never.type = "checkbox";
    label.title = t("updates.inForum");
    label.append(never, el("span", "", t("updates.dontShow")));
    const done = el("button", "gw__btn gw__btn--primary gu__done", t("updates.gotIt"));
    done.addEventListener("click", () => close());
    foot.append(label, done);
  }

  function show(i: number): void {
    at = Math.max(0, Math.min(cards.length - 1, i));
    const c = cards[at]!;
    img.src = c.src;
    // The title of the overview is already the heading.
    const overview = isOverview(update, c);
    const line = overview ? updateSummary(update) : c.line;
    img.alt = [c.title, line].filter(Boolean).join(". ");
    caption.replaceChildren(...(overview ? [] : [el("b", "", c.title)]), el("span", "", line));
    count.textContent = `${at + 1} / ${cards.length}`;
    prev.disabled = at === 0;
    next.disabled = at === cards.length - 1;
    const following = cards[at + 1];
    if (following) new Image().src = following.src;
    drawTalk();
  }

  function drawTalk(): void {
    if (!o.feedback || !topic) return;
    const feedback: CardFeedback = {
      ...o.feedback,
      comment: (about, card) => {
        close();
        o.feedback!.comment(about, card);
      },
    };
    talk.replaceChildren(cardFeedbackRow({ topic, card: cards[at]!, feedback }));
  }

  function close(): void {
    if (closeOpen !== close) return;
    closeOpen = null;
    if (never?.checked) turnSplashOff();
    window.removeEventListener("keydown", onKey, true);
    root.hidden = true;
    pages.destroy();
    root.remove();
  }

  function onKey(e: KeyboardEvent): void {
    if (e.key === "ArrowLeft") show(at - 1);
    else if (e.key === "ArrowRight") show(at + 1);
    else return;
    // Not for walking as well.
    e.stopPropagation();
    e.preventDefault();
  }

  for (const type of ["pointerdown", "pointerup", "click", "dblclick", "wheel", "contextmenu"] as const) {
    root.addEventListener(type, (e) => e.stopPropagation());
  }
  let swipeFrom: number | null = null;
  img.addEventListener("pointerdown", (e) => (swipeFrom = e.clientX));
  img.addEventListener("pointerup", (e) => {
    const moved = swipeFrom === null ? 0 : e.clientX - swipeFrom;
    swipeFrom = null;
    if (Math.abs(moved) > SWIPE_PX) show(at + (moved < 0 ? 1 : -1));
  });

  closeOpen = close;
  show(o.start ?? 0);
  root.hidden = false;
  window.addEventListener("keydown", onKey, true);
  markUpdateSeen(update.version);
  void o.feedback?.api.release(update.version).then(
    (loaded) => {
      topic = loaded;
      drawTalk();
    },
    () => {
      // Offline, or a server that does not know this release yet: the cards are still worth reading.
      talk.hidden = true;
    }
  );
}

/** The first card is fetched before the splash opens; without it there is nothing to show. */
export async function loadFirstCard(update: GameUpdate): Promise<boolean> {
  const img = new Image();
  img.src = update.cards[0]!.src;
  return img.decode().then(
    () => true,
    () => false
  );
}
