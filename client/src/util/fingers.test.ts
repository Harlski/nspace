import { describe, expect, it } from "vitest";
import { Fingers } from "./fingers.js";

const at = { x: 10, y: 10 };
const ev = (pointerId: number, timeStamp: number, more: Partial<PointerEvent> = {}): PointerEvent =>
  ({ pointerId, timeStamp, pointerType: "touch", buttons: 1, isPrimary: false, ...more }) as PointerEvent;

describe("Fingers", () => {
  it("counts two that land one after the other", () => {
    const f = new Fingers();
    f.down(ev(1, 0, { isPrimary: true }), at);
    f.down(ev(2, 300), { x: 20, y: 20 });
    expect(f.pair()).toMatchObject([at, { x: 20, y: 20 }]);
    expect(f.other(1)).toMatchObject({ x: 20, y: 20 });
  });

  it("forgets one that was never lifted when the next one is the first again", () => {
    const f = new Fingers();
    f.down(ev(1, 0), at);
    f.down(ev(2, 10, { isPrimary: true }), at);
    expect(f.ids()).toEqual([2]);
  });

  it("forgets one that was never lifted when it has been quiet, also if the browser still counts it", () => {
    const f = new Fingers();
    f.down(ev(1, 0), at);
    f.move(ev(1, 400), at);
    f.down(ev(2, 1000), at);
    expect(f.ids()).toEqual([1, 2]);
    f.lift(2);
    f.down(ev(3, 1200), at);
    expect(f.ids()).toEqual([3]);
  });

  it("takes one that only rested back when it moves", () => {
    const f = new Fingers();
    f.down(ev(1, 0), at);
    f.down(ev(2, 5000), at);
    expect(f.size).toBe(1);
    expect(f.move(ev(1, 5100), at)).toBeNull();
    expect(f.pair()).not.toBeNull();
    expect(f.move(ev(1, 5200), at)).toMatchObject(at);
  });

  it("does not count what moves without pressing", () => {
    const f = new Fingers();
    f.move(ev(1, 0, { buttons: 0 }), at);
    f.move(ev(1, 0, { pointerType: "mouse" }), at);
    expect(f.size).toBe(0);
  });
});
