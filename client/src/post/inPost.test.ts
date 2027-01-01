import { setSharedTranslator, createTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountGuestFront } from "../guest/front.js";

let scrolled: (ratio: number) => void;
let hidden = false;

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(tell: (e: { intersectionRatio: number }[]) => void) {
      scrolled = (intersectionRatio) => tell([{ intersectionRatio }]);
    }
    observe(): void {}
  });
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState(null, "", "/");
  document.body.innerHTML = "";
});

describe("a post that nobody looks at", () => {
  it("gives up the place after a while, and not when they are back in time", async () => {
    const { onAway } = await import("./inPost.js");
    const away = vi.fn();
    onAway(1000, away);
    scrolled(0.1);
    vi.advanceTimersByTime(900);
    scrolled(1);
    vi.advanceTimersByTime(5000);
    expect(away).not.toHaveBeenCalled();
    hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(1000);
    expect(away).toHaveBeenCalledOnce();
  });

  it("also when it was scrolled away before they were in", async () => {
    const { onAway, seen } = await import("./inPost.js");
    await seen();
    onAway(1000, () => {})();
    scrolled(0);
    const away = vi.fn();
    const stop = onAway(1000, away);
    vi.advanceTimersByTime(1000);
    expect(away).toHaveBeenCalledOnce();
    stop();
  });

  it("waits for somebody to look at it again", async () => {
    const { onAway, seen } = await import("./inPost.js");
    onAway(1000, () => {})();
    scrolled(0);
    const back = vi.fn();
    void seen().then(back);
    await vi.advanceTimersByTimeAsync(5000);
    expect(back).not.toHaveBeenCalled();
    scrolled(1);
    await vi.advanceTimersByTimeAsync(0);
    expect(back).toHaveBeenCalledOnce();
  });
});

describe("the card of the Arcade in a post", () => {
  const you = { token: "t", address: "guest:arcade-1", name: "Happy Panda" };
  const front = (who: typeof you | null) => {
    setSharedTranslator(createTranslator("en"));
    const app = document.body.appendChild(document.createElement("div"));
    mountGuestFront({ app, you: who, onPlay: async () => {}, onSignIn: () => {} });
    return app;
  };

  it("has nothing to sign in with, but what they agree to", () => {
    expect(front(you).querySelector(".front__link")).not.toBeNull();
    document.body.innerHTML = "";
    history.replaceState(null, "", "/play.html?arcade");
    const app = front(you);
    expect(app.querySelector(".front__link")).toBeNull();
    expect(app.querySelectorAll(".front__terms a")).toHaveLength(2);
    expect(app.querySelector(".front__meanwhile")).toBeNull();
  });

  it("offers a game without a place when there is none", () => {
    history.replaceState(null, "", "/play.html?arcade");
    const app = front(null);
    expect(app.querySelector(".front__meanwhile")?.getAttribute("href")).toBe("/play.html?big-bounce");
    expect(app.querySelector(".front__play")?.textContent).toBe("Try again");
  });
});
