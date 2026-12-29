import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { describe, expect, it } from "vitest";
import { pageEnd, pageStarts, paged, type Span } from "./pages.js";

const rows = (count: number, height: number): Span[] => Array.from({ length: count }, (_, i) => [i * height, (i + 1) * height]);

describe("pageStarts", () => {
  it("has one page when everything fits", () => {
    expect(pageStarts(rows(4, 50), 200, 200)).toEqual([0]);
  });

  it("starts a page with the first row that does not fit whole", () => {
    expect(pageStarts(rows(9, 50), 220, 450)).toEqual([0, 200, 400]);
  });

  it("does not cut a tall thing next to short ones", () => {
    // Two columns: rows on the left, one tall card on the right.
    const all: Span[] = [...rows(6, 50), [90, 260]];
    const starts = pageStarts(all, 200, 300);
    expect(starts).toEqual([0, 50, 90, 250]);
    // The row from 50 to 100 is whole on the second page, though the third one starts at 90.
    expect(starts.slice(1).map((next, i) => pageEnd(all, starts[i]!, next, 200))).toEqual([50, 100, 260]);
  });

  it("keeps a heading with what follows it", () => {
    const heading: Span = [160, 190];
    expect(pageStarts([[0, 160], heading, [190, 260]], 200, 260, [heading])).toEqual([0, 160]);
  });

  it("cuts what is higher than a page, as nothing else is left", () => {
    expect(pageStarts([[0, 500]], 200, 500)).toEqual([0, 200, 400]);
  });

  it("makes no page of empty space", () => {
    expect(pageStarts(rows(4, 50), 200, 260)).toEqual([0]);
  });

  it("does not run forever without anything to measure", () => {
    expect(pageStarts([], 100, 1000)).toEqual([0]);
    expect(pageStarts([[0, 1e9]], 1, 1e9).length).toBeLessThanOrEqual(500);
  });
});

describe("paged", () => {
  it("gets to the last page although something sticks out of the end of the content", async () => {
    setSharedTranslator(createTranslator("en"));
    // Three buttons of 100px in a view of 220px. The last one has a touch area 10px larger.
    const view = document.createElement("div");
    const buttons = [0, 1, 2].map(() => document.createElement("button"));
    view.append(...buttons);
    document.body.append(view);
    const padding = () => parseFloat(view.style.paddingBottom) || 0;
    const full = () => Math.max(310, 300 + padding());
    let top = 0;
    Object.defineProperties(view, {
      clientHeight: { get: () => 220 },
      scrollHeight: { get: full },
      scrollTop: {
        get: () => top,
        set(y: number) {
          top = Math.max(0, Math.min(full() - 220, y));
          setTimeout(() => view.dispatchEvent(new Event("scroll")));
        },
      },
    });
    view.getBoundingClientRect = () => new DOMRect(0, 0, 100, 220);
    buttons.forEach((b, i) => (b.getBoundingClientRect = () => new DOMRect(0, i * 100 - top, 100, 100)));
    const pages = paged(view);
    pages.refresh();
    expect(pages.count()).toBe(2);
    pages.bar.querySelector<HTMLButtonElement>(".pages__btn--next")!.click();
    await new Promise((r) => setTimeout(r, 30));
    expect(pages.page()).toBe(1);
    expect(top).toBe(200);
    pages.destroy();
  });
});
