/**
 * Pages instead of scrolling. `paged(view)` takes an element that would have to scroll and shows its
 * content one page at a time, with the buttons ‹ 1 / 3 › below it. Nothing is cut in half: a page
 * ends above the first row, card or line of text that does not fit completely.
 *
 * The content stays as it is, so a window draws its list without knowing about pages. The page
 * follows by itself when the content or the size changes, when something in it gets the focus, and
 * when code sets `scrollTop` (0 is the first page). With a single page there are no buttons.
 */
import { t } from "@nspace/i18n";

/** Top and bottom of something that must not be cut, in pixels from the top of the content. */
export type Span = readonly [top: number, bottom: number];

export type Pages = {
  /** The bar with the buttons. */
  bar: HTMLElement;
  first(): void;
  go(page: number): void;
  /** Go to the page with this in it. */
  show(el: Element): void;
  /** Measure again now, instead of before the next frame. */
  refresh(): void;
  page(): number;
  count(): number;
  destroy(): void;
};

export type PagesOptions = {
  /** Where the buttons go, before what is there. Without it: right below the content. */
  slot?: HTMLElement;
  /** These always stay in one piece, next to what is recognised by itself. */
  keep?: string;
  /** These stay on the page of what follows them. */
  heading?: string;
  onChange?: (page: number, count: number) => void;
};

/**
 * Where each page starts. `spans` are the things that must not be cut, `headings` the ones among
 * them that belong to what follows. A thing higher than a page is cut, as there is no other way.
 */
export function pageStarts(spans: readonly Span[], height: number, total: number, headings: readonly Span[] = []): number[] {
  const starts = [0];
  if (height < 1 || total <= height + 1) return starts;
  const sorted = [...spans].sort((a, b) => a[0] - b[0]);
  const heads = new Set(headings.map((h) => h[0]));
  for (let from = 0; starts.length < 500; ) {
    const limit = from + height;
    if (total <= limit + 1) break;
    // The first thing that does not fit starts the next page. If that cuts another one, that one does.
    let next = limit;
    for (;;) {
      const cut = sorted.find(([top, bottom]) => top < next - 0.5 && bottom > next + 0.5 && top > from + 0.5);
      if (!cut) break;
      next = cut[0];
    }
    const over = sorted.find(([top]) => top >= next - 0.5);
    if (over && over[0] > next) next = Math.min(over[0], limit);
    // No heading alone at the end of a page.
    for (;;) {
      const last = sorted.filter(([top]) => top < next - 0.5 && top > from + 0.5).at(-1);
      if (!last || !heads.has(last[0])) break;
      next = last[0];
    }
    if (next <= from + 0.5) next = limit;
    // Only empty space is left over.
    if (!sorted.some(([, bottom]) => bottom > next + 0.5)) break;
    starts.push(next);
    from = next;
  }
  return starts;
}

/**
 * Where a page stops showing. Usually where the next one starts, except next to something tall that
 * moved on to the next page: what still fits beside it is shown whole.
 */
export function pageEnd(spans: readonly Span[], from: number, next: number, height: number): number {
  return spans.reduce((end, [top, bottom]) => (top >= from - 0.5 && top < next - 0.5 && bottom <= from + height + 0.5 ? Math.max(end, bottom) : end), next);
}

const WHOLE = "button,input,select,textarea,img,canvas,svg,video,label,[data-page-keep]";
const HEADING = "h2,h3,h4,h5,[data-page-heading]";
const SWIPE_PX = 36;
const WHEEL_PAUSE_MS = 260;

let nextId = 0;

const chevron = (d: string): string =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export function paged(view: HTMLElement, opts: PagesOptions = {}): Pages {
  const keep = opts.keep ? `${WHOLE},${opts.keep}` : WHOLE;
  const heading = opts.heading ? `${HEADING},${opts.heading}` : HEADING;

  const bar = document.createElement("div");
  bar.className = "pages";
  bar.hidden = true;
  bar.setAttribute("role", "group");
  view.id ||= `paged-${++nextId}`;
  bar.setAttribute("aria-controls", view.id);
  const step = (cls: string, path: string, by: number): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `pages__btn ${cls}`;
    b.innerHTML = chevron(path);
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      go(at + by);
    });
    return b;
  };
  const prev = step("pages__btn--prev", "M15 5l-7 7 7 7", -1);
  const next = step("pages__btn--next", "M9 5l7 7-7 7", 1);
  const label = document.createElement("span");
  label.className = "pages__label";
  label.setAttribute("aria-live", "polite");
  bar.append(prev, label, next);
  if (opts.slot) opts.slot.prepend(bar);
  else view.after(bar);
  view.classList.add("paged");

  let starts = [0];
  let ends: number[] = [];
  let at = 0;
  let height = 0;
  let total = 0;
  let frame = 0;
  /** What we set ourselves, so that the scroll event of it is not taken for somebody else's. */
  let own = 0;

  function measureSpans(): { spans: Span[]; heads: Span[] } {
    const spans: Span[] = [];
    const heads: Span[] = [];
    const zero = view.getBoundingClientRect().top + view.clientTop - view.scrollTop;
    const add = (r: DOMRect, head = false): void => {
      if (r.height < 0.5 || r.width < 0.5) return;
      const span: Span = [r.top - zero, r.bottom - zero];
      spans.push(span);
      if (head) heads.push(span);
    };
    const visit = (el: Element): void => {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.position === "absolute" || style.position === "fixed") return;
      if (style.display !== "contents") {
        const r = el.getBoundingClientRect();
        if (r.height < 0.5) return;
        const head = el.matches(heading);
        // A frame or a background makes it one thing: a card, a row, a chip. So does a short paragraph.
        const card = el.tagName === "LI" || (el.tagName === "P" && r.height <= height / 2) || style.borderTopWidth !== "0px" || (style.backgroundColor !== "rgba(0, 0, 0, 0)" && style.backgroundColor !== "transparent") || style.backgroundImage !== "none";
        if (head || el.matches(keep) || (card && r.height <= height)) {
          add(r, head);
          return;
        }
      }
      for (const node of el.childNodes) {
        if (node instanceof Element) visit(node);
        else if (node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim()) {
          const range = document.createRange();
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) add(r);
        }
      }
    };
    for (const child of view.children) visit(child);
    return { spans, heads };
  }

  function apply(): void {
    const from = starts[at] ?? 0;
    const to = ends[at];
    view.scrollTop = from;
    own = view.scrollTop;
    // Hide what already belongs to the next page.
    const rest = to === undefined ? 0 : Math.max(0, from + height - to);
    view.style.clipPath = rest > 0.5 ? `inset(0 0 ${rest}px 0)` : "";
    prev.disabled = at === 0;
    next.disabled = at >= starts.length - 1;
    label.textContent = `${at + 1} / ${starts.length}`;
    prev.setAttribute("aria-label", t("pages.prev"));
    next.setAttribute("aria-label", t("pages.next"));
    bar.setAttribute("aria-label", t("pages.of", { page: at + 1, count: starts.length }));
    opts.onChange?.(at, starts.length);
  }

  function refresh(): void {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!view.isConnected || view.clientHeight < 1) {
      bar.hidden = true;
      return;
    }
    const from = starts[at] ?? 0;
    // First without the buttons: they take room themselves.
    bar.hidden = true;
    view.style.paddingBottom = "";
    view.style.clipPath = "";
    if (view.scrollHeight > view.clientHeight + 1) bar.hidden = false;
    height = view.clientHeight;
    total = view.scrollHeight;
    ends = [];
    if (bar.hidden) starts = [0];
    else {
      const { spans, heads } = measureSpans();
      // The padding at the end is no content.
      const end = spans.reduce((m, [, bottom]) => Math.max(m, bottom), 0);
      starts = pageStarts(spans, height, Math.min(total, end + 1), heads);
      ends = starts.slice(1).map((next, i) => pageEnd(spans, starts[i]!, next, height));
      if (starts.length === 1) bar.hidden = true;
      // Room for the last page to start at the top.
      const missing = starts.at(-1)! + height - total;
      if (missing > 0) {
        const padding = (parseFloat(getComputedStyle(view).paddingBottom) || 0) + missing;
        view.style.paddingBottom = `${padding}px`;
        // What sticks out of the end, such as a larger touch area, was counted in the total before.
        const short = starts.at(-1)! + height - view.scrollHeight;
        if (short > 0) view.style.paddingBottom = `${padding + short}px`;
      }
    }
    // Stay with what was at the top.
    at = pageOf(from);
    apply();
  }
  function refreshSoon(): void {
    if (!frame) frame = requestAnimationFrame(refresh);
  }

  function pageOf(y: number): number {
    let page = 0;
    while (page + 1 < starts.length && starts[page + 1]! <= y + 1) page++;
    return page;
  }

  function go(page: number): void {
    const to = Math.max(0, Math.min(starts.length - 1, page));
    if (to === at) return;
    at = to;
    apply();
  }

  function show(el: Element): void {
    if (!view.contains(el)) return;
    // It may have been added just now.
    refresh();
    if (height) go(pageOf(el.getBoundingClientRect().top - view.getBoundingClientRect().top - view.clientTop + view.scrollTop));
  }

  // Code moved the content to a place of its own, such as the top.
  function onScroll(): void {
    if (Math.abs(view.scrollTop - own) < 1.5) return;
    at = pageOf(view.scrollTop);
    apply();
  }

  function onFocus(e: FocusEvent): void {
    const el = e.target as Element;
    // A press only gets the focus where it can be seen.
    if (!touch && starts.length > 1) show(el);
  }

  let wheelAt = 0;
  function onWheel(e: WheelEvent): void {
    if (starts.length < 2 || e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelAt < WHEEL_PAUSE_MS || Math.abs(e.deltaY) < 4) return;
    wheelAt = now;
    go(at + Math.sign(e.deltaY));
  }

  // Swipe sideways, or up as if scrolling.
  let touch: { id: number; x: number; y: number } | null = null;
  let swallowClick = false;
  function onDown(e: PointerEvent): void {
    swallowClick = false;
    touch = null;
    if (e.pointerType === "mouse" || starts.length < 2) return;
    if ((e.target as Element).closest('input,textarea,select,canvas,[contenteditable="true"],[data-no-swipe]')) return;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  function onMove(e: PointerEvent): void {
    if (!touch || touch.id !== e.pointerId) return;
    const dx = e.clientX - touch.x;
    const dy = e.clientY - touch.y;
    const far = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    if (Math.abs(far) < SWIPE_PX) return;
    touch = null;
    swallowClick = true;
    go(at + (far < 0 ? 1 : -1));
  }
  function onClick(e: MouseEvent): void {
    if (!swallowClick) return;
    swallowClick = false;
    e.preventDefault();
    e.stopPropagation();
  }
  function onUp(): void {
    touch = null;
  }

  function onKeydown(e: KeyboardEvent): void {
    if (e.key !== "PageDown" && e.key !== "PageUp") return;
    if (starts.length < 2) return;
    e.preventDefault();
    e.stopPropagation();
    go(at + (e.key === "PageDown" ? 1 : -1));
  }

  view.addEventListener("scroll", onScroll);
  view.addEventListener("focusin", onFocus);
  view.addEventListener("wheel", onWheel, { passive: false });
  view.addEventListener("pointerdown", onDown);
  view.addEventListener("pointermove", onMove);
  view.addEventListener("pointerup", onUp);
  view.addEventListener("pointercancel", onUp);
  view.addEventListener("click", onClick, true);
  view.addEventListener("keydown", onKeydown);
  // A picture without a fixed size moves what is below it.
  view.addEventListener("load", refreshSoon, true);
  // Things that fly in are not in their place while they are measured.
  view.addEventListener("animationend", refreshSoon);
  const size = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(refreshSoon);
  size?.observe(view);
  const content = new MutationObserver((changes) => {
    if (changes.some((c) => c.target !== view || c.type === "childList")) refreshSoon();
  });
  content.observe(view, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden", "class", "open"] });
  refreshSoon();

  return {
    bar,
    first: () => go(0),
    go,
    show,
    refresh,
    page: () => at,
    count: () => starts.length,
    destroy() {
      cancelAnimationFrame(frame);
      size?.disconnect();
      content.disconnect();
      view.removeEventListener("scroll", onScroll);
      view.removeEventListener("focusin", onFocus);
      view.removeEventListener("wheel", onWheel);
      view.removeEventListener("pointerdown", onDown);
      view.removeEventListener("pointermove", onMove);
      view.removeEventListener("pointerup", onUp);
      view.removeEventListener("pointercancel", onUp);
      view.removeEventListener("click", onClick, true);
      view.removeEventListener("keydown", onKeydown);
      view.removeEventListener("load", refreshSoon, true);
      view.removeEventListener("animationend", refreshSoon);
      view.classList.remove("paged");
      view.style.clipPath = "";
      view.style.paddingBottom = "";
      bar.remove();
    },
  };
}
