import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createColorField } from "./colorField.js";

beforeEach(() => {
  setSharedTranslator(createTranslator("en"));
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function mount() {
  const onInput = vi.fn();
  const onCommit = vi.fn();
  const field = createColorField({ label: "Block color", onInput, onCommit });
  document.body.append(field.root);
  const get = <T extends HTMLElement>(q: string): T => field.root.querySelector<T>(q)!;
  const square = get(".color-field__square");
  const bar = get(".color-field__hue");
  const code = get<HTMLInputElement>(".color-field__code");
  for (const el of [square, bar]) {
    el.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100);
    const held = new Set<number>();
    el.setPointerCapture = (id) => void held.add(id);
    el.hasPointerCapture = (id) => held.has(id);
    el.releasePointerCapture = (id) => {
      held.delete(id);
      el.dispatchEvent(new PointerEvent("lostpointercapture"));
    };
  }
  const point = (el: HTMLElement, type: string, x: number, y: number): void =>
    void el.dispatchEvent(new PointerEvent(type, { pointerId: 1, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  return { field, onInput, onCommit, square, bar, code, point };
}

describe("color field", () => {
  it("reaches every color with the square and the bar", () => {
    const { field, square, bar, point } = mount();
    point(bar, "pointerdown", 5, 100 / 3);
    bar.releasePointerCapture(1);
    point(square, "pointerdown", 100, 0);
    expect(field.rgb()).toBe(0x00ff00);
    point(square, "pointermove", 0, 0);
    expect(field.rgb()).toBe(0xffffff);
    point(square, "pointermove", 40, 130);
    expect(field.rgb()).toBe(0x000000);
    // Out of black the hue is still the one that was chosen.
    point(square, "pointermove", 100, 0);
    expect(field.rgb()).toBe(0x00ff00);
  });

  it("shows every step, sends now and then, and always sends the last one", () => {
    const { onInput, onCommit, field, square, point } = mount();
    point(square, "pointerdown", 100, 0);
    for (let x = 99; x > 60; x--) point(square, "pointermove", x, 0);
    expect(onInput).toHaveBeenCalledTimes(40);
    expect(onCommit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(onCommit).toHaveBeenCalledOnce();
    point(square, "pointermove", 20, 0);
    square.releasePointerCapture(1);
    expect(onCommit).toHaveBeenLastCalledWith(field.rgb());
    const sent = onCommit.mock.calls.length;
    vi.advanceTimersByTime(500);
    expect(onCommit).toHaveBeenCalledTimes(sent);
  });

  it("leaves the finger alone when a color comes from elsewhere", () => {
    const { field, square, point, onInput } = mount();
    point(square, "pointerdown", 100, 0);
    const held = field.rgb();
    field.set(0x123456);
    expect(field.rgb()).toBe(held);
    square.releasePointerCapture(1);
    onInput.mockClear();
    field.set(0x123456);
    expect(field.rgb()).toBe(0x123456);
    expect(onInput).not.toHaveBeenCalled();
  });

  it("takes a typed code and goes back with Escape", () => {
    const { field, code, onCommit } = mount();
    field.set(0x112233);
    code.focus();
    code.value = "#ff8800";
    code.dispatchEvent(new Event("input"));
    expect(field.rgb()).toBe(0xff8800);
    code.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(field.rgb()).toBe(0x112233);
    expect(onCommit).toHaveBeenLastCalledWith(0x112233);
    code.focus();
    code.value = "no color";
    code.dispatchEvent(new Event("input"));
    code.blur();
    expect(field.rgb()).toBe(0x112233);
    expect(code.value).toBe("#112233");
  });

  it("works with the arrow keys", () => {
    const { field, square, bar, onCommit } = mount();
    const key = (el: HTMLElement, k: string): void => void el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    key(square, "ArrowDown");
    expect(field.rgb()).toBe(0xf70000);
    key(bar, "ArrowDown");
    expect(field.rgb() & 0xff00).toBeGreaterThan(0);
    expect(onCommit).toHaveBeenCalledTimes(2);
  });
});
