import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pressAnyhow } from "./press.js";

let pressed: ReturnType<typeof vi.fn<() => void>>;
let b: HTMLButtonElement;
const pointer = (type: string, x: number, y: number, pointerId = 1): void => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: pointerId }, pointerType: { value: "touch" }, isPrimary: { value: pointerId === 1 } });
  (type === "pointerdown" ? b : window).dispatchEvent(e);
};

beforeEach(() => {
  b = document.body.appendChild(document.createElement("button"));
  b.getBoundingClientRect = () => ({ left: 100, top: 10, right: 140, bottom: 50, width: 40, height: 40 }) as DOMRect;
  b.setPointerCapture = () => {};
  pressed = vi.fn<() => void>();
  pressAnyhow(b, pressed);
});
afterEach(() => b.remove());

it("counts for a second finger, for which a browser sends no click", () => {
  pointer("pointerdown", 120, 30, 2);
  expect(pressed).not.toHaveBeenCalled();
  b.dispatchEvent(Object.assign(new MouseEvent("pointerup", { bubbles: true, clientX: 122, clientY: 31 }), { pointerId: 2 }));
  expect(pressed).toHaveBeenCalledTimes(1);
});

it("counts once, also when the click comes after it, and by the keys", () => {
  pointer("pointerdown", 120, 30);
  b.dispatchEvent(Object.assign(new MouseEvent("pointerup", { bubbles: true, clientX: 120, clientY: 30 }), { pointerId: 1 }));
  b.click();
  expect(pressed).toHaveBeenCalledTimes(1);
  vi.spyOn(performance, "now").mockReturnValue(performance.now() + 5000);
  b.click();
  expect(pressed).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
});

it("does not count when they let go far away from it", () => {
  pointer("pointerdown", 120, 30);
  b.dispatchEvent(Object.assign(new MouseEvent("pointerup", { bubbles: true, clientX: 300, clientY: 300 }), { pointerId: 1 }));
  expect(pressed).not.toHaveBeenCalled();
});
