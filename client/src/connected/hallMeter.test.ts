import { beforeEach, describe, expect, it, vi } from "vitest";
import { HallMeter } from "./hallMeter.js";
import type { HallPlayer, HallRun } from "./hallTypes.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k) }));
vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: () => Promise.resolve("") }));

const player = (address: string, points: number, more: Partial<HallPlayer> = {}): HallPlayer => ({ address, name: address, me: address === "ADA", out: false, points, gained: 0, ...more });
const run = (players: HallPlayer[], more: Partial<HallRun> = {}): HallRun => ({ id: 1, game: "crossfire", mode: players.length > 1 ? "together" : "alone", phase: "go", leftMs: 0, players, ...more }) as HallRun;

describe("what stands at the upper edge of a game", () => {
  let meter: HallMeter;
  const at = (s: string): HTMLElement => meter.root.querySelector<HTMLElement>(s)!;
  beforeEach(() => void (meter = new HallMeter()));

  it("counts points up, and says how many came", () => {
    meter.show(run([player("ADA", 0)]), {}, false);
    expect([at(".cwm-points").textContent, at(".cwm-plus").className]).toEqual(["0", "cwm-plus"]);
    meter.show(run([player("ADA", 15)]), {}, false);
    expect([at(".cwm-points").textContent, at(".cwm-plus").textContent]).toEqual(["15", "+15"]);
    // Another run begins at the beginning.
    meter.show(run([player("ADA", 0)], { id: 2 }), {}, false);
    expect(at(".cwm-plus").classList.contains("is-on")).toBe(false);
  });

  it("says once that they are better than ever, and once that they are ahead of everybody", () => {
    const passed = vi.fn();
    meter = new HallMeter(passed);
    const show = (points: number, id = 1): unknown[] => {
      meter.show(run([player("ADA", points)], { id, beat: { own: 40, top: 90 } }), {}, false);
      return [at(".cwm-points").classList.contains("is-best"), at(".cwm-crown").hidden, at(".cwm-beat").textContent];
    };
    expect(show(40)).toEqual([false, true, ""]);
    expect(show(45)).toEqual([true, true, "hall.over.record"]);
    show(60);
    expect(show(91)).toEqual([true, false, "hall.over.first"]);
    show(120);
    expect(passed.mock.calls.flat()).toEqual([1, 2]);
    expect(show(0, 2).slice(0, 2)).toEqual([false, true]);
  });

  it("says what the points are when they are something else", () => {
    meter.show(run([player("ADA", 7)]), { unit: "rooms" }, false);
    expect([at(".cwm-unit").textContent, at(".cwm-points").getAttribute("aria-label")]).toEqual(["rooms", "7 rooms"]);
    meter.show(run([player("ADA", 7)]), {}, false);
    expect(at(".cwm-unit").hidden).toBe(true);
  });

  it("does not say every single step of a game that counts steps", () => {
    const show = (n: number): boolean => {
      meter.show(run([player("ADA", n)]), { grows: true }, false);
      return at(".cwm-plus").classList.contains("is-on");
    };
    expect([show(0), show(1), show(3), show(14)]).toEqual([false, false, false, true]);
    expect([at(".cwm-points").textContent, at(".cwm-plus").textContent]).toEqual(["14", "+11"]);
  });

  it("shows few parts one by one, and many as a line", () => {
    const parts = (of: number): number => {
      meter.show(run([player("ADA", 0)]), { goal: { done: 1, of } }, false);
      return at(".cwm-goal").children.length;
    };
    expect([parts(8), parts(9)]).toEqual([8, 1]);
  });

  it("shows the lives that are left, and that one is gone", () => {
    const show = (left: number): void => meter.show(run([player("ADA", 0)]), { lives: { left, of: 3 } }, false);
    const full = (): number => meter.root.querySelectorAll(".cwm-lives svg:not(.is-gone)").length;
    show(3);
    expect([full(), at(".cwm-lives").classList.contains("is-hit")]).toEqual([3, false]);
    show(2);
    expect([full(), at(".cwm-lives").classList.contains("is-hit")]).toEqual([2, true]);
    show(1);
    expect(at(".cwm-lives").classList.contains("is-last")).toBe(true);
  });

  it("puts whoever is ahead first, and marks this player", () => {
    const show = (ada: number, bob: number, watched = false): string[] => {
      meter.show(run([player("ADA", ada), player("BOB", bob, { out: true })]), {}, watched);
      return [...meter.root.querySelectorAll<HTMLElement>(".cwm-people li")].map((li) => `${li.dataset.of} ${li.className}`);
    };
    expect(show(0, 0)).toEqual(["ADA is-me", "BOB is-out"]);
    expect(show(5, 9)).toEqual(["BOB is-out", "ADA is-me is-up"]);
    expect(show(5, 9, true)[1], "whoever watches is nobody of them").toBe("ADA ");
    meter.show(run([player("ADA", 3)]), {}, false);
    expect(at(".cwm-people").hidden).toBe(true);
  });

  it("shows what a game says about each of them instead of the points, in its order", () => {
    meter.show(run([player("ADA", 50), player("BOB", 20)]), { people: [{ a: "BOB", text: "Room 4" }, { a: "ADA", text: "Room 3" }] }, false);
    expect([...meter.root.querySelectorAll<HTMLElement>(".cwm-people li")].map((li) => `${li.dataset.of} ${li.lastElementChild!.textContent}`)).toEqual(["BOB Room 4", "ADA Room 3"]);
  });

  it("says what to do, and what the game is about only while there is nothing else to say", () => {
    const one = run([player("ADA", 0)]);
    meter.show(one, { about: "about it" }, false);
    expect(at(".cwm-says").textContent).toBe("about it");
    meter.show(one, { about: "about it", hint: "now this", tone: "bad" }, false);
    expect([at(".cwm-says").textContent, at(".cwm-says").classList.contains("is-bad")]).toEqual(["now this", true]);
    meter.show(one, {}, false);
    expect(at(".cwm-says").classList.contains("is-on")).toBe(false);
    meter.show(null, {}, false);
    expect(meter.root.hidden).toBe(true);
  });
});
