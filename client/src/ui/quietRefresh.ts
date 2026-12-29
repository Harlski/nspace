/**
 * Puts newer content into a list the player is already looking at, without getting in the way.
 *
 * Rows carry a `data-key`. Rows that stay are changed in place, only where they differ: focus,
 * scrolling and a press that is going on survive, and so do their click handlers, which must not
 * hold on to anything but what the key stands for. New, gone and moved rows would shift others
 * under a pointer or finger, so they wait until nobody points at the list; focus and scrolling
 * follow the row they were on.
 */
const WAIT_MS = 200;
/** Drawn later or by somebody else (faces, looks, tips): left as they are for the same row. */
const LEAVE = "img, svg, canvas, [data-preset-id], [role=tooltip]";

/** Redraws that wait for their list to be free. */
const waiting = new WeakMap<HTMLElement, ReturnType<typeof setInterval>>();

let finger: Node | null = null;
if (typeof window !== "undefined") {
  for (const type of ["touchstart", "touchend", "touchcancel"] as const) {
    window.addEventListener(type, (e) => (finger = (e.touches[0]?.target as Node) ?? null), {
      capture: true,
      passive: true,
    });
  }
}

/** A finger or the mouse is on it, or text in it is selected. */
function inUse(list: HTMLElement): boolean {
  if (finger) return list.contains(finger);
  const selection = document.getSelection();
  if (selection && !selection.isCollapsed && list.contains(selection.anchorNode)) return true;
  // A touch screen keeps `:hover` on what was tapped last.
  return window.matchMedia("(hover: hover)").matches && list.matches(":hover");
}

function sameShape(a: Node, b: Node): boolean {
  if (a.nodeName !== b.nodeName) return false;
  if (a instanceof HTMLElement && b instanceof HTMLElement) {
    if (a.dataset.key !== b.dataset.key || a.dataset.presetId !== b.dataset.presetId) return false;
  }
  if (a instanceof Element && a.matches(LEAVE)) return true;
  return (
    a.childNodes.length === b.childNodes.length &&
    [...a.childNodes].every((child, i) => sameShape(child, b.childNodes[i]!))
  );
}

function copy(from: Node, to: Node): void {
  if (!(from instanceof Element) || !(to instanceof Element)) {
    if (to.nodeValue !== from.nodeValue) to.nodeValue = from.nodeValue;
    return;
  }
  if (to.matches(LEAVE)) return;
  for (const { name } of [...to.attributes]) if (!from.hasAttribute(name)) to.removeAttribute(name);
  for (const { name, value } of [...from.attributes]) {
    if (to.getAttribute(name) !== value) to.setAttribute(name, value);
  }
  from.childNodes.forEach((child, i) => copy(child, to.childNodes[i]!));
}

const rowsIn = (node: Node): HTMLElement[] =>
  node instanceof HTMLElement
    ? [...(node.dataset.key !== undefined ? [node] : []), ...node.querySelectorAll<HTMLElement>("[data-key]")]
    : [];

const rowOf = (list: HTMLElement, key: string | undefined): HTMLElement | undefined =>
  key === undefined
    ? undefined
    : rowsIn(list).find((el) => el.dataset.key === key);

function replace(list: HTMLElement, next: readonly Node[], scroller: HTMLElement): void {
  const focused = document.activeElement;
  const focusRow = list.contains(focused) ? focused!.closest<HTMLElement>("[data-key]") : null;
  const view = scroller.getBoundingClientRect().top;
  const firstSeen =
    scroller.scrollTop > 0
      ? rowsIn(list).find((el) => el.getBoundingClientRect().bottom > view)
      : undefined;
  const was = firstSeen?.getBoundingClientRect().top ?? 0;
  const scrolled = scroller.scrollTop;
  list.replaceChildren(...next);
  scroller.scrollTop = scrolled;
  const seenNow = rowOf(list, firstSeen?.dataset.key);
  if (seenNow) scroller.scrollTop += seenNow.getBoundingClientRect().top - was;
  if (focusRow) {
    const row = rowOf(list, focusRow.dataset.key);
    const again = row?.matches("button, a, [tabindex]") ? row : row?.querySelector<HTMLElement>("button:not(:disabled), a, [tabindex]");
    again?.focus({ preventScroll: true });
  }
}

/** Draws now, or as soon as nobody points at the list; not at all if it is closed or redrawn before. */
export function whenFree(list: HTMLElement, draw: () => void): void {
  clearInterval(waiting.get(list));
  if (!list.firstChild || !inUse(list)) {
    draw();
    return;
  }
  const now = [...list.childNodes];
  const wait = setInterval(() => {
    const gone = !list.isConnected || now.some((node) => node.parentNode !== list);
    if (!gone && inUse(list)) return;
    clearInterval(wait);
    if (!gone) draw();
  }, WAIT_MS);
  waiting.set(list, wait);
}

export function quietRefresh(
  list: HTMLElement,
  next: readonly Node[],
  opts: {
    /** What scrolls the list, when it is not the list itself. */
    scroller?: HTMLElement;
    /** The newer content is up. */
    drawn?: () => void;
  } = {}
): void {
  clearInterval(waiting.get(list));
  const now = [...list.childNodes];
  if (now.length === next.length && now.every((node, i) => sameShape(node, next[i]!))) {
    now.forEach((node, i) => copy(next[i]!, node));
    opts.drawn?.();
    return;
  }
  // The rows that stay are right at once, whatever else has to wait.
  const nextRows = next.flatMap(rowsIn);
  for (const row of now.flatMap(rowsIn)) {
    const newer = nextRows.find((r) => sameShape(row, r));
    if (newer) copy(newer, row);
  }
  whenFree(list, () => {
    replace(list, next, opts.scroller ?? list);
    opts.drawn?.();
  });
}
