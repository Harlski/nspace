import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeHistory } from "./fakeHistory.js";
import { createOverlayBackStack, isNspaceOverlayState } from "./overlayBackStack.js";

describe("createOverlayBackStack", () => {
  let historyStates: unknown[];
  let historyIndex: number;

  beforeEach(() => {
    historyStates = [{ seed: true }];
    historyIndex = 0;
    vi.stubGlobal("history", {
      pushState: (state: unknown) => {
        historyStates.splice(historyIndex + 1);
        historyStates.push(state);
        historyIndex = historyStates.length - 1;
      },
      back: () => {
        if (historyIndex > 0) historyIndex -= 1;
        window.dispatchEvent(new PopStateEvent("popstate", { state: historyStates[historyIndex] }));
      },
      replaceState: (state: unknown) => {
        historyStates[historyIndex] = state;
      },
      go: (n: number) => {
        historyIndex = Math.max(0, historyIndex + n);
        window.dispatchEvent(new PopStateEvent("popstate", { state: historyStates[historyIndex] }));
      },
      get state() {
        return historyStates[historyIndex];
      },
    });
    vi.stubGlobal("location", { href: "https://nimiq.space/" });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("calls onPop when the user presses back on an open overlay", () => {
    const onPop = vi.fn();
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    stack.push("profile", onPop);

    history.back();

    expect(onPop).toHaveBeenCalledOnce();
    expect(stack.isOpen("profile")).toBe(false);
    uninstall();
  });

  it("re-pushes history when onPop returns true (inner layer handled)", () => {
    const onPop = vi.fn(() => true);
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    stack.push("profile", onPop);
    const depthBefore = historyStates.length;

    history.back();

    expect(onPop).toHaveBeenCalledOnce();
    expect(stack.isOpen("profile")).toBe(true);
    expect(historyStates.length).toBe(depthBefore);
    expect(isNspaceOverlayState(history.state, "profile")).toBe(true);
    uninstall();
  });

  it("dismiss syncs history without running onPop", () => {
    const onPop = vi.fn();
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    stack.push("profile", onPop);

    stack.dismiss("profile");

    expect(onPop).not.toHaveBeenCalled();
    expect(stack.isOpen("profile")).toBe(false);
    uninstall();
  });

  it("steps back over a closed overlay, and the next back closes the one below", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    const below = vi.fn();
    stack.push("forum", below);
    const at = historyIndex;
    stack.push("profile", () => {});
    stack.dismiss("profile");
    await new Promise((r) => setTimeout(r));
    expect(historyIndex).toBe(at);

    history.back();
    expect(below).toHaveBeenCalledOnce();
    uninstall();
  });

  it("hands the entry over when one overlay replaces another", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    stack.push("bag", () => {});
    const at = historyIndex;
    const onPop = vi.fn();
    stack.dismiss("bag");
    stack.push("rooms", onPop);
    await new Promise((r) => setTimeout(r));
    expect(historyIndex).toBe(at);
    expect(isNspaceOverlayState(history.state, "rooms")).toBe(true);

    history.back();
    expect(onPop).toHaveBeenCalledOnce();
    uninstall();
  });

  it("re-traps history on empty back when onEmptyBack is not provided", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    const depthBefore = historyStates.length;

    history.back();
    await Promise.resolve();

    expect(historyStates.length).toBe(depthBefore);
    expect(isNspaceOverlayState(history.state)).toBe(false);
    expect((history.state as { nspace?: { trap?: boolean } }).nspace?.trap).toBe(true);
    uninstall();
  });

  it("allows exit on empty back when onEmptyBack returns true", async () => {
    const onEmptyBack = vi.fn(() => true);
    const stack = createOverlayBackStack({ onEmptyBack });
    const uninstall = stack.install();
    const depthBefore = historyStates.length;

    history.back();
    await Promise.resolve();

    expect(onEmptyBack).toHaveBeenCalledOnce();
    expect(historyStates.length).toBe(depthBefore);
    uninstall();
  });

  it("does not push duplicate overlay ids", () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    stack.push("profile", () => {});
    const depthAfterFirst = historyStates.length;
    stack.push("profile", () => {});

    expect(historyStates.length).toBe(depthAfterFirst);
    uninstall();
  });
});

describe("with steps that take a moment", () => {
  let browser: ReturnType<typeof fakeHistory>;
  const settle = () => new Promise((r) => setTimeout(r, 40));

  beforeEach(() => {
    browser = fakeHistory();
    vi.stubGlobal("location", { href: "https://nimiq.space/" });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the game open when a window opens while the step back for the menu is on its way", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    for (let i = 0; i < 4; i++) {
      stack.push("menu", () => {});
      stack.dismiss("menu");
      await new Promise((r) => setTimeout(r, 2));
      const closed = vi.fn();
      stack.push("late", closed);
      await settle();
      expect(isNspaceOverlayState(history.state, "late")).toBe(true);
      history.back();
      await settle();
      expect(closed).toHaveBeenCalledOnce();
      expect(stack.isOpen("late")).toBe(false);
      expect(history.state).toMatchObject({ nspace: { trap: true } });
    }
    expect(browser.left()).toBe(false);
    uninstall();
  });

  it("closes one overlay for one press when both steps meet", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    const closed = vi.fn();
    stack.push("window", closed);
    stack.push("question", () => {});
    history.back();
    stack.dismiss("question");
    await settle();
    expect(closed).toHaveBeenCalledOnce();
    expect(history.state).toMatchObject({ nspace: { trap: true } });
    uninstall();
  });

  it("opens the next one from inside the one that back closes", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    stack.push("topic", () => stack.push("forum", () => {}));
    history.back();
    await settle();
    expect(stack.top()).toBe("forum");
    expect(isNspaceOverlayState(history.state, "forum")).toBe(true);
    uninstall();
  });

  it("counts as open while it closes, so that it does not end up there twice", async () => {
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    let steps = 2;
    const sync = () => {
      if (!stack.isOpen("build")) stack.push("build", back);
    };
    const back = () => {
      sync();
      return --steps > 0;
    };
    sync();
    for (const open of [true, false]) {
      history.back();
      await settle();
      expect(stack.isOpen("build")).toBe(open);
      expect(browser.depth()).toBe(open ? 2 : 1);
    }
    uninstall();
  });

  it("goes on when a step back never arrives", async () => {
    vi.useFakeTimers();
    try {
      const stack = createOverlayBackStack();
      const uninstall = stack.install();
      stack.push("window", () => {});
      const go = vi.spyOn(history, "go").mockImplementationOnce(() => {});
      stack.dismiss("window");
      await vi.advanceTimersByTimeAsync(10);
      stack.push("next", () => {});
      expect(isNspaceOverlayState(history.state, "next")).toBe(false);
      await vi.advanceTimersByTimeAsync(2000);
      expect(go).toHaveBeenCalledOnce();
      expect(browser.depth()).toBe(2);
      stack.dismiss("next");
      await vi.advanceTimersByTimeAsync(10);
      expect(browser.depth()).toBe(1);
      uninstall();
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks before leaving, and the question itself leaves the history as it was", async () => {
    const stack: ReturnType<typeof createOverlayBackStack> = createOverlayBackStack({
      onEmptyBack: async () => {
        stack.push("leave", () => {});
        await settle();
        stack.dismiss("leave");
        return false;
      },
    });
    const uninstall = stack.install();
    for (let i = 0; i < 3; i++) {
      history.back();
      await settle();
      expect(stack.isOpen("leave")).toBe(true);
      await settle();
      expect(history.state).toMatchObject({ nspace: { trap: true } });
    }
    expect(browser.left()).toBe(false);
    uninstall();
  });

  it("does not take entries from before a reload for its own", async () => {
    history.pushState({ nspace: { overlay: "shop", visit: "before", depth: 2 } }, "");
    const stack = createOverlayBackStack();
    const uninstall = stack.install();
    const depth = browser.depth();
    history.back();
    await settle();
    expect(browser.depth()).toBe(depth);
    expect(history.state).toMatchObject({ nspace: { trap: true } });
    uninstall();
  });
});

describe("isNspaceOverlayState", () => {
  it("matches overlay ids", () => {
    expect(isNspaceOverlayState({ nspace: { overlay: "profile" } }, "profile")).toBe(true);
    expect(isNspaceOverlayState({ nspace: { overlay: "profile" } }, "shop")).toBe(false);
    expect(isNspaceOverlayState({ nspace: { trap: true } })).toBe(false);
  });
});
