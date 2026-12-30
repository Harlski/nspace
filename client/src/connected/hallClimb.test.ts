import { expect, it, vi } from "vitest";
import { Climb, beaten } from "./hallClimb.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k) }));

const rows = [{ place: 1, name: "Ada", points: 95, me: true }, { place: 2, name: "Bob", points: 90, me: false }, { place: 3, name: "Cleo", points: 40, me: false }];
const seen = (c: Climb): string[] => [...c.root.children].sort((a, b) => at(a) - at(b)).map((li) => `${li.querySelector("i")!.textContent} ${li.querySelector("span")!.textContent}`);
const at = (li: Element): number => Number((li as HTMLElement).style.getPropertyValue("--at"));

it("knows what a run has got past", () => {
  const beat = { own: 10, top: 90 };
  expect([10, 11, 90, 91].map((n) => beaten(beat, n))).toEqual([0, 1, 1, 2]);
  expect([beaten(undefined, 99), beaten({ own: null, top: null }, 99)]).toEqual([0, 0]);
});

it("goes up past one after the other, and is at the top in the end", () => {
  const passed = vi.fn();
  const c = new Climb(passed);
  c.set({ from: 3, rows });
  expect(seen(c)).toEqual(["1 Bob", "2 Cleo", "3 Ada"]);
  c.frame(260 + 340);
  expect(seen(c)).toEqual(["1 Bob", "2 Ada", "3 Cleo"]);
  c.frame(c.ms);
  expect(seen(c)).toEqual(["1 Ada", "2 Bob", "3 Cleo"]);
  expect(c.root.classList.contains("is-done")).toBe(true);
  expect(passed.mock.calls.flat()).toEqual([1, 2]);
  expect(c.root.querySelectorAll("em svg").length).toBe(1);
  // A recording can stand still in the middle, and go back.
  c.frame(0);
  expect(seen(c)).toEqual(["1 Bob", "2 Cleo", "3 Ada"]);
  c.set(undefined);
  expect([c.root.hidden, c.ms]).toEqual([true, 0]);
});

it("only passes those they were behind before", () => {
  const c = new Climb();
  c.set({ from: 2, rows });
  expect(seen(c)).toEqual(["1 Bob", "2 Ada", "3 Cleo"]);
});

it("says rooms and moves where these count", () => {
  const c = new Climb();
  c.set({ from: null, rows: [{ place: 1, name: "Ada", points: 7, moves: 41, me: true }] });
  expect(c.root.querySelector("b")!.textContent).toBe('7hall.moves {"n":41}');
});
