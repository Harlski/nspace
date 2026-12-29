import { describe, expect, it } from "vitest";
import { WaveCards } from "./waves.js";

const who = (c: WaveCards, nowMs: number): string[] => c.cards(nowMs).map((w) => w.address);

describe("WaveCards", () => {
  it("shows a wave until it is answered or ten seconds old", () => {
    const c = new WaveCards(() => ({ x: 1, y: 2 }));
    c.add("ada", "Ada", 0);
    expect(c.cards(100)).toEqual([expect.objectContaining({ kind: "wave", waving: "Ada", x: 1, y: 2 })]);
    expect(who(c, 10_001)).toEqual([]);
    expect(c.take("ada")).toBe(false);
    c.add("ada", "Ada", 20_000);
    expect(c.take("ada")).toBe(true);
    expect(who(c, 20_001)).toEqual([]);
  });

  it("keeps the two newest, and none over somebody out of view", () => {
    const c = new WaveCards((a) => (a === "cem" ? null : { x: 0, y: 0 }));
    for (const a of ["ada", "bo", "cem"]) c.add(a, a, 0);
    expect(who(c, 1)).toEqual(["bo"]);
  });
});
