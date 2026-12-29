import { afterEach, expect, it } from "vitest";
import { createNotes, fitNotes, notes } from "./notes.js";

afterEach(() => document.body.replaceChildren());

it("gives everything that reports the same column, and its own place where there is none", () => {
  const elsewhere = document.createElement("div");
  document.body.append(elsewhere);
  expect(notes(elsewhere)).toBe(elsewhere);
  const column = createNotes();
  document.body.append(column);
  expect(notes(elsewhere)).toBe(column);
});

it("lets wait what has no room left, but never the first one", () => {
  const column = createNotes();
  document.body.append(column);
  const heights = [100, 60, 80, 30, 0];
  const list = heights.map(() => document.createElement("div"));
  column.append(...list);
  const waits = (el: Element) => el.classList.contains("hud-notes__waits");
  let room = 200;
  column.getBoundingClientRect = () => new DOMRect(0, 0, 100, room);
  list.forEach((el, i) => {
    el.getBoundingClientRect = () => {
      if (waits(el)) return new DOMRect(0, 0, 0, 0);
      const top = list.slice(0, i).reduce((sum, other, k) => sum + (waits(other) ? 0 : heights[k]!), 0);
      return new DOMRect(0, top, 100, heights[i]!);
    };
  });
  fitNotes(column, list);
  expect(list.map(waits)).toEqual([false, false, true, false, false]);
  room = 20;
  fitNotes(column, list);
  expect(list.map(waits)).toEqual([false, true, true, true, false]);
  room = 400;
  fitNotes(column, list);
  expect(list.map(waits)).toEqual([false, false, false, false, false]);
});
