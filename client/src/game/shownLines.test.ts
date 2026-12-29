import { expect, it } from "vitest";
import { ShownLines } from "./shownLines.js";

const line = (at: number, text = "hi", fromAddress = "a") => ({ at, text, fromAddress });

it("adds only the lines that were missed", () => {
  const shown = new ShownLines();
  const talk = [line(1), line(2), line(2, "hi", "b"), line(3)];
  expect(talk.slice(0, 2).map((l) => shown.add(l))).toEqual([true, true]);
  expect(talk.filter((l) => shown.add(l))).toEqual(talk.slice(2));
  expect(talk.filter((l) => shown.add(l))).toEqual([]);
  // Another room: its lines are all new.
  shown.clear();
  expect(talk.every((l) => shown.add(l))).toBe(true);
});

it("knows at least as many lines as the server repeats", () => {
  const shown = new ShownLines();
  for (let i = 0; i < 1000; i++) shown.add(line(i));
  for (let i = 950; i < 1000; i++) expect(shown.add(line(i))).toBe(false);
});
