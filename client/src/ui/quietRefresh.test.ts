import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { quietRefresh } from "./quietRefresh.js";

let list: HTMLElement;
const row = (key: string, text = key): HTMLElement => {
  const li = document.createElement("li");
  li.dataset.key = key;
  const btn = document.createElement("button");
  btn.textContent = text;
  li.append(btn);
  return li;
};
const texts = (): string[] => [...list.children].map((c) => c.textContent!);
const touch = (type: string, target?: Element): void => {
  const e = new Event(type, { bubbles: true });
  Object.assign(e, { touches: target ? [{ target }] : [] });
  (target ?? document.body).dispatchEvent(e);
};

describe("quietRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    list = document.createElement("ul");
    document.body.append(list);
    list.append(row("a"), row("b"));
  });
  afterEach(() => {
    touch("touchend");
    list.remove();
    vi.useRealTimers();
  });

  it("changes the same rows in place, also under a finger", () => {
    const [a, b] = [...list.children];
    b!.querySelector("button")!.focus();
    touch("touchstart", a!);
    quietRefresh(list, [row("a", "a: 3 players"), row("b")]);
    expect(texts()).toEqual(["a: 3 players", "b"]);
    expect([...list.children]).toEqual([a, b]);
    expect(document.activeElement).toBe(b!.querySelector("button"));
  });

  it("lets other rows wait until the finger is off the list", () => {
    const drawn = vi.fn();
    touch("touchstart", list.firstElementChild!);
    quietRefresh(list, [row("new"), row("a", "a, newer"), row("b")], { drawn });
    vi.advanceTimersByTime(2_000);
    expect(texts()).toEqual(["a, newer", "b"]);
    expect(drawn).not.toHaveBeenCalled();
    touch("touchend");
    vi.advanceTimersByTime(300);
    expect(texts()).toEqual(["new", "a, newer", "b"]);
    expect(drawn).toHaveBeenCalledOnce();
  });

  it("drops waiting rows when the list was drawn anew", () => {
    touch("touchstart", list.firstElementChild!);
    quietRefresh(list, [row("old answer")]);
    list.replaceChildren(row("another tab"));
    touch("touchend");
    vi.advanceTimersByTime(300);
    expect(texts()).toEqual(["another tab"]);
  });

  it("keeps the focus on its row when rows move", () => {
    list.lastElementChild!.querySelector("button")!.focus();
    quietRefresh(list, [row("b"), row("new"), row("a")]);
    expect(document.activeElement?.textContent).toBe("b");
  });
});
