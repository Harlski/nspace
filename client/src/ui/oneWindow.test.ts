import { afterEach, describe, expect, it, vi } from "vitest";
import { closeWindows, onWindowsChanged, topWindow, windowClosed, windowOpened, type WindowId } from "./oneWindow.js";

/** A window that behaves like the real ones: closing it reports back. */
const open = (id: WindowId, over?: WindowId) => {
  const close = vi.fn(() => windowClosed(id));
  windowOpened(id, close, over);
  return close;
};

describe("one window at a time", () => {
  afterEach(closeWindows);

  it("closes the open window when another opens", () => {
    const bag = open("bag");
    const rooms = open("rooms");
    expect(bag).toHaveBeenCalledOnce();
    expect(rooms).not.toHaveBeenCalled();
    expect(topWindow()).toBe("rooms");
  });

  it("does not close a window that opens again", () => {
    const first = open("forum");
    open("forum");
    expect(first).not.toHaveBeenCalled();
    expect(topWindow()).toBe("forum");
  });

  it("keeps the window underneath, and closes both for a third", () => {
    const forum = open("forum");
    const profile = open("profile", "forum");
    expect(forum).not.toHaveBeenCalled();
    expect(topWindow()).toBe("profile");
    open("rooms");
    expect(profile).toHaveBeenCalledOnce();
    expect(forum).toHaveBeenCalledOnce();
    expect(topWindow()).toBe("rooms");
  });

  it("closes what lies over a window with it, and comes back to it otherwise", () => {
    open("forum");
    const profile = open("profile", "forum");
    windowClosed("profile");
    expect(topWindow()).toBe("forum");
    open("profile", "forum");
    windowClosed("forum");
    expect(topWindow()).toBeNull();
    expect(profile).not.toHaveBeenCalled();
  });

  it("only stacks over the window it names", () => {
    const bag = open("bag");
    open("profile", "forum");
    expect(bag).toHaveBeenCalledOnce();
  });

  it("tells listeners the final state", () => {
    const seen: (string | null)[] = [];
    const off = onWindowsChanged(() => seen.push(topWindow()));
    open("bag");
    open("rooms");
    windowClosed("rooms");
    off();
    expect(seen).toEqual(["bag", "rooms", null]);
  });
});
