import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPanelIntent } from "./panelIntent.js";

describe("panel intent", () => {
  let root: HTMLElement;
  let bag: HTMLButtonElement;
  const soon = vi.fn();
  const pointer = (type: string, pointerType: string): void => {
    bag.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { pointerType }));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    soon.mockClear();
    root = document.createElement("div");
    bag = document.createElement("button");
    root.append(bag);
    createPanelIntent(soon)(root, () => "bag");
  });
  afterEach(() => vi.useRealTimers());

  it("asks when the mouse rests on a button, not when it passes by", () => {
    pointer("pointerover", "mouse");
    vi.advanceTimersByTime(40);
    root.dispatchEvent(new Event("pointerleave"));
    vi.advanceTimersByTime(1_000);
    expect(soon).not.toHaveBeenCalled();
    pointer("pointerover", "mouse");
    vi.advanceTimersByTime(100);
    expect(soon).toHaveBeenCalledExactlyOnceWith("bag");
  });

  it("asks once in five seconds, however often the button is touched", () => {
    for (let i = 0; i < 40; i++) {
      pointer("pointerdown", "touch");
      vi.advanceTimersByTime(100);
    }
    expect(soon).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1_100);
    pointer("pointerdown", "touch");
    expect(soon).toHaveBeenCalledTimes(2);
  });

  it("does not ask for a panel that is open: its button closes it", () => {
    bag.setAttribute("aria-expanded", "true");
    pointer("pointerdown", "mouse");
    expect(soon).not.toHaveBeenCalled();
  });
});
