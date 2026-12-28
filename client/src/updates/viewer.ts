/** Shows the cards of one release: as a splash after login, from the forum's Updates tab, or on /patchnotes. */
import "./updates.css";
import { getSharedTranslator, t } from "@nspace/i18n";
import type { ReleaseTopic } from "../forum/api.js";
import { cardFeedbackRow, type CardFeedback } from "../forum/cards.js";
import type { OverlayBackStack } from "../ui/overlayBackStack.js";
import { isOverview, updateSummary, type GameUpdate } from "./collect.js";
import { markUpdateSeen, turnSplashOff } from "./seen.js";

const BACK_ID = "game-update";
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

let closeOpen: ((fromHistory?: boolean) => void) | null = null;

export function openUpdate(
  update: GameUpdate,
  o: {
    parent: HTMLElement;
    overlayBack?: OverlayBackStack;
    splash?: boolean;
    start?: number;
    /** Lets players react to each card and comment on it. */
    feedback?: CardFeedback;
  }
): void {
  closeOpen?.();
  const { cards } = update;
  const cameFrom = document.activeElement;
  let at = 0;

  const root = el("div", "gu");
  const backdrop = el("div", "gu__backdrop");
  const dialog = el("section", "gu__dialog");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-label", t("updates.whatsNew", { version: update.version }));
  dialog.tabIndex = -1;

  const head = el("header", "gu__head");
  const heading = el("h2", "gu__title", t("updates.whatsNew", { version: update.version }));
  const closeBtn = el("button", "gu__icon", "×");
  closeBtn.setAttribute("aria-label", t("common.close"));
  head.append(heading, el("span", "gu__date", updateDate(update)), closeBtn);

  const img = el("img", "gu__card");
  img.width = 1600;
  img.height = 900;
  img.draggable = false;
  const caption = el("div", "gu__caption");
  caption.setAttribute("aria-live", "polite");

  const talk = el("div", "gu__talk");
  talk.hidden = !o.feedback;
  let topic: ReleaseTopic | null = null;

  const foot = el("footer", "gu__foot");
  const prev = el("button", "gu__icon", "‹");
  const next = el("button", "gu__icon", "›");
  prev.setAttribute("aria-label", t("updates.previous"));
  next.setAttribute("aria-label", t("updates.next"));
  const count = el("span", "gu__count");
  const pager = el("div", "gu__pager");
  pager.append(prev, count, next);
  pager.hidden = cards.length < 2;
  const done = el("button", "gu__done", t(o.splash ? "updates.gotIt" : "common.close"));

  let never: HTMLInputElement | null = null;
  const left = el("div", "gu__left");
  if (o.splash) {
    const label = el("label", "gu__never");
    never = el("input", "");
    never.type = "checkbox";
    label.append(never, el("span", "", t("updates.dontShow")));
    left.append(label, el("small", "gu__hint", t("updates.inForum")));
  }
  foot.append(left, pager, done);
  dialog.append(head, img, caption, talk, foot);
  root.append(backdrop, dialog);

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

  function close(fromHistory = false): void {
    if (closeOpen !== close) return;
    closeOpen = null;
    if (never?.checked) turnSplashOff();
    if (!fromHistory) o.overlayBack?.dismiss(BACK_ID);
    window.removeEventListener("keydown", onKey, true);
    root.remove();
    if (cameFrom instanceof HTMLElement && cameFrom !== document.body) cameFrom.focus({ preventScroll: true });
  }

  function onKey(e: KeyboardEvent): void {
    // Walking and shortcuts must not go through to the game.
    e.stopPropagation();
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") show(at - 1);
    else if (e.key === "ArrowRight") show(at + 1);
    else if (e.key === "Tab") {
      const stops = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input")].filter((x) => x.offsetParent);
      const first = stops[0];
      const last = stops[stops.length - 1];
      const now = document.activeElement;
      if (e.shiftKey ? now === first || now === dialog : now === last || !dialog.contains(now)) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
      return;
    } else return;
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
  backdrop.addEventListener("click", () => close());
  closeBtn.addEventListener("click", () => close());
  done.addEventListener("click", () => close());
  prev.addEventListener("click", () => show(at - 1));
  next.addEventListener("click", () => show(at + 1));

  closeOpen = close;
  show(o.start ?? 0);
  o.parent.append(root);
  o.overlayBack?.push(BACK_ID, () => {
    close(true);
    return false;
  });
  window.addEventListener("keydown", onKey, true);
  dialog.focus({ preventScroll: true });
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
