import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeHistory } from "./fakeHistory.js";
import { createOverlayBackStack } from "./overlayBackStack.js";
import { gameWindow, layerOpened, useBackStack } from "./window.js";

const escape = (): boolean => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 80));

beforeEach(() => setSharedTranslator(createTranslator("en")));
afterEach(() => {
  useBackStack(null);
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("gameWindow", () => {
  function mount(onBack?: () => boolean) {
    const close = vi.fn(() => {
      win.root.hidden = true;
    });
    const win = gameWindow({ parent: document.body, id: "test", onClose: close, onBack });
    return { win, close };
  }

  it("closes with ✕, with a tap beside it and with Escape", async () => {
    const { win, close } = mount();
    const ways = [() => win.head.close.click(), () => win.root.querySelector<HTMLElement>(".gw__shade")!.click(), escape];
    for (const [i, way] of ways.entries()) {
      win.root.hidden = false;
      await settle();
      way();
      expect(close).toHaveBeenCalledTimes(i + 1);
      await settle();
    }
    escape();
    expect(close).toHaveBeenCalledTimes(ways.length);
  });

  it("goes back one step first", async () => {
    let inside = true;
    const { win, close } = mount(() => {
      const was = inside;
      inside = false;
      return was;
    });
    win.root.hidden = false;
    await settle();
    escape();
    expect(close).not.toHaveBeenCalled();
    win.head.back.click();
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("layerOpened", () => {
  it("lets Escape close the last one opened, and only that one", () => {
    const first = vi.fn(() => closeFirst());
    const second = vi.fn(() => closeSecond());
    const closeFirst = layerOpened("first", first);
    const closeSecond = layerOpened("second", second);
    escape();
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
    escape();
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([1, 1]);
  });

  it("answers to the back button, and leaves Escape to something else on top", async () => {
    fakeHistory();
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    useBackStack(stack);
    const back = vi.fn();
    layerOpened("window", back);
    stack.push("other", () => {});
    escape();
    expect(back).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i++) {
      history.back();
      await settle();
    }
    expect(back).toHaveBeenCalledOnce();
    expect(stack.top()).toBe(null);
    uninstall();
  });
});
