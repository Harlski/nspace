import { describe, expect, it } from "vitest";
import { TwoFingers, type TwoFingerMove } from "./twoFingers.js";

type P = { x: number; y: number };

/** Moves two fingers in small steps, one after the other as a browser reports them. */
function drag(from: [P, P], to: [P, P], steps = 20): TwoFingerMove {
  const fingers = new TwoFingers(...from);
  const at: [P, P] = [from[0], from[1]];
  const sum: TwoFingerMove = { spread: 1, turn: 0, slide: 0, x: 0, y: 0 };
  for (let i = 1; i <= steps; i++) {
    for (const f of [0, 1] as const) {
      at[f] = { x: from[f].x + ((to[f].x - from[f].x) * i) / steps, y: from[f].y + ((to[f].y - from[f].y) * i) / steps };
      const m = fingers.move(...at);
      if (!m) continue;
      sum.spread *= m.spread;
      sum.turn += m.turn;
      sum.slide += m.slide;
    }
  }
  return sum;
}

describe("two fingers", () => {
  const a = { x: 100, y: 200 };
  const b = { x: 200, y: 200 };

  it("zoom without turning when they go apart, also a little crooked", () => {
    const m = drag([a, b], [{ x: 50, y: 195 }, { x: 250, y: 207 }]);
    expect(m.spread).toBeGreaterThan(1.6);
    expect(m.turn).toBe(0);
    expect(m.slide).toBe(0);
  });

  it("zoom when one of them stays where it is", () => {
    const m = drag([a, b], [a, { x: 300, y: 200 }]);
    expect(m.spread).toBeGreaterThan(1.6);
    expect(m.slide).toBe(0);
  });

  it("turn when they go around each other", () => {
    const m = drag([a, b], [{ x: 115, y: 165 }, { x: 185, y: 235 }]);
    expect(m.turn).toBeGreaterThan(0.5);
    expect(m.spread).toBe(1);
  });

  it("slide when both go down", () => {
    const m = drag([a, b], [{ x: 102, y: 280 }, { x: 203, y: 280 }]);
    expect(m.slide).toBeGreaterThan(60);
    expect(m.turn).toBe(0);
    expect(m.spread).toBe(1);
  });

  it("do nothing before it is clear what they do", () => {
    expect(new TwoFingers(a, b).move(a, { x: 206, y: 202 })).toBeNull();
  });
});
