import { describe, expect, it } from "vitest";
import { NewsClock, TimeLine } from "./hallClock.js";

/** The same every time. */
function noise(seed = 7): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe("the clock of the news", () => {
  it("goes by the fastest of them, so that one that is late moves nothing", () => {
    const clock = new NewsClock();
    const [far, offset] = [85, 1_234_567];
    const next = noise();
    const said = Array.from({ length: 200 }, (_, i) => 1000 + i * 180);
    const off = said.map((at) => {
      // Every tenth one is held up on its way.
      const late = next() * 25 + (next() < 0.1 ? 220 : 0);
      return clock.came(at + offset, at + far + late) - at;
    });
    const settled = off.slice(40);
    expect(Math.max(...settled) - Math.min(...settled), "it stays where it is").toBeLessThan(6);
    expect(Math.max(...settled), "and is as far behind as the way is long").toBeLessThan(far + 8);
  });

  it("learns a longer way after a while, and starts anew with another connection", () => {
    const clock = new NewsClock();
    clock.came(0, 50);
    let last = 0;
    for (let i = 1; i <= 41; i++) last = clock.came(i * 100, i * 100 + 200) - i * 100;
    expect(last).toBe(200);
    clock.forget();
    expect(clock.came(5, 9000)).toBe(9000);
    expect(clock.came(undefined, 77), "a server that does not say when").toBe(77);
  });
});

describe("the line of what is left", () => {
  /** What is on screen at 60 pictures a second, as the time that is left changes. */
  function film(left: (t: number) => number, ms: number, total = 4000): number[] {
    const line = new TimeLine();
    const out: number[] = [];
    for (let t = 0; t <= ms; t += 1000 / 60) out.push(line.at("round 1", left(t), total, t + 5000));
    return out;
  }
  const jumps = (seen: number[], from = 12): number => Math.max(...seen.slice(from).map((v, i) => (i ? Math.abs(v - seen[from + i - 1]!) : 0)));

  it("fills up quickly, and then runs down evenly", () => {
    const seen = film((t) => 4000 - t, 4000);
    expect(Math.max(...seen)).toBeGreaterThan(0.9);
    expect(jumps(seen)).toBeLessThan(0.0045);
    expect(seen.at(-1)).toBeLessThan(0.005);
  });

  it("runs faster when everybody has chosen, and does not jump there", () => {
    const seen = film((t) => (t < 1500 ? 4000 - t : 2500 - t), 2500);
    expect(jumps(seen)).toBeLessThan(0.02);
    expect(seen.at(-1), "just in time").toBeLessThan(0.02);
  });

  it("stands still when somebody changes their mind, and never goes back up", () => {
    const seen = film((t) => (t < 1500 || t > 1900 ? 4000 - t : 2500 - t), 4000);
    expect(jumps(seen)).toBeLessThan(0.02);
    expect(seen.slice(12).every((v, i, all) => !i || v <= all[i - 1]!)).toBe(true);
    expect(seen.at(-1)).toBeLessThan(0.005);
  });

  it("is full again for the next round", () => {
    const line = new TimeLine();
    for (let t = 0; t < 1000; t += 16) line.at("1", 1000 - t, 1000, t);
    const seen = Array.from({ length: 15 }, (_, i) => line.at("2", 3000 - i * 16, 3000, 1000 + i * 16));
    expect(seen.at(-1)).toBeGreaterThan(0.9);
    expect(Math.max(...seen.map((v, i) => (i ? v - seen[i - 1]! : 0))), "in one movement").toBeLessThan(0.2);
  });
});
