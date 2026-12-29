/**
 * What reports at the top of the game stands in one column (`hud-notes.css`), so that nothing covers
 * anything else: a knock at the door, an achievement, a run, whose home this is, gold, a new version.
 * Their order is in the style, not in the order they arrive. What has no room left above the chat
 * waits until something before it is gone.
 */
import "./hud-notes.css";

const CLASS = "hud-notes";
const WAITS = "hud-notes__waits";
/** The single ones. Knocks, invitations and requests come together in a box of their own. */
const SINGLE = ":scope > :not(.cw-notices), .cwh-card, .cwf-prompt";

export function createNotes(): HTMLElement {
  const root = document.createElement("div");
  root.className = CLASS;
  if (typeof ResizeObserver !== "undefined") watch(root);
  return root;
}

/** The column, or `parent` where there is none, such as before the game. */
export function notes(parent: HTMLElement): HTMLElement {
  return document.querySelector<HTMLElement>(`.${CLASS}`) ?? parent;
}

function watch(root: HTMLElement): void {
  let list: HTMLElement[] = [];
  let frame = 0;
  const soon = (): void => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      fitNotes(root, list);
    });
  };
  const size = new ResizeObserver(soon);
  const collect = (): void => {
    const now = [...root.querySelectorAll<HTMLElement>(SINGLE)];
    if (now.length === list.length && now.every((el, i) => el === list[i])) return;
    for (const el of list) if (!now.includes(el)) size.unobserve(el);
    for (const el of now) if (!list.includes(el)) size.observe(el);
    list = now;
    soon();
  };
  size.observe(root);
  new MutationObserver(collect).observe(root, { childList: true, subtree: true });
}

/** From the top down: hides what would reach out of the column. The first one always shows. */
export function fitNotes(root: HTMLElement, list: readonly HTMLElement[]): void {
  for (const el of list) el.classList.remove(WAITS);
  const column = root.getBoundingClientRect();
  const shown = list
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    .filter(({ box }) => box.height > 0)
    .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
  for (const { el } of shown.slice(1)) {
    const box = el.getBoundingClientRect();
    if (box.bottom > column.bottom + 1 || box.right > column.right + 1) el.classList.add(WAITS);
  }
}
