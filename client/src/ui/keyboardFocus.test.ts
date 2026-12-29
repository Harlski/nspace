import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { trackKeyboardFocus } from "./keyboardFocus.js";

const press = (key: string): void => void window.dispatchEvent(new KeyboardEvent("keydown", { key }));
const click = (el: HTMLElement): void => {
  el.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  el.focus();
};
const tabTo = (el: HTMLElement): void => {
  press("Tab");
  el.focus();
};

describe("trackKeyboardFocus", () => {
  let game: AbortController;
  let focus: ReturnType<typeof trackKeyboardFocus>;
  let map: HTMLButtonElement;
  let rooms: HTMLButtonElement;

  beforeEach(() => {
    document.body.innerHTML = "<button>Map</button><button>Rooms</button>";
    [map, rooms] = document.body.querySelectorAll("button") as unknown as [HTMLButtonElement, HTMLButtonElement];
    game = new AbortController();
    focus = trackKeyboardFocus(game.signal);
  });
  afterEach(() => game.abort());

  it("is on a control after Tab, also for the Enter that follows", () => {
    expect(focus.onControl()).toBe(false);
    tabTo(map);
    press("Enter");
    expect(focus.onControl()).toBe(true);
    expect(document.documentElement.dataset.focus).toBe("keyboard");
  });

  it("is not on a button that was clicked, whatever key follows", () => {
    click(map);
    press("Shift");
    press("Enter");
    expect(focus.onControl()).toBe(false);
    expect(document.documentElement.dataset.focus).toBe("pointer");
  });

  it("is not on a clicked button when Tab did something else", () => {
    click(map);
    press("Tab");
    expect(focus.onControl()).toBe(false);
  });

  it("ends with the next click, and when nothing has the focus", () => {
    tabTo(map);
    map.blur();
    expect([focus.onControl(), focus.inUse()]).toEqual([false, true]);
    tabTo(rooms);
    click(map);
    expect([focus.onControl(), focus.inUse()]).toEqual([false, false]);
  });

  it("leaves nothing behind when the game closes", () => {
    game.abort();
    tabTo(map);
    expect(document.documentElement.dataset.focus).toBeUndefined();
  });
});
