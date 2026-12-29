import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { getSharedTranslator } from "@nspace/i18n";
import { createRoomLikeNews, newLikesLine, type OwnRoomLikes, type RoomLook } from "./roomLikeNews.js";

const HOUR = 3_600_000;
const NOW = new Date(2026, 11, 28, 12, 0).getTime();
const home = (likes: number, count: number, agoMs: number | null = null, id = "home"): OwnRoomLikes => ({
  id,
  likes,
  seen: { count, at: agoMs === null ? null : Date.now() - agoMs },
});

let sent: RoomLook[][] = [];
let dot = false;
function start() {
  const news = createRoomLikeNews({ send: (l) => sent.push(l), onChange: () => (dot = news.news().some((r) => r.unread)) });
  return news;
}

beforeEach(() => {
  sent = [];
  dot = false;
  getSharedTranslator().setLocale("en");
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it("says since when, by the calendar and not by 24 hours", () => {
  const at = (...d: [number, number, number, number, number]): number => new Date(...d).getTime();
  expect(newLikesLine(1, null)).toBe("1 new like");
  expect(newLikesLine(2, at(2026, 11, 28, 0, 1))).toBe("2 new likes since you last looked");
  expect(newLikesLine(2, at(2026, 11, 27, 23, 59))).toBe("2 new likes since yesterday");
  expect(newLikesLine(1, at(2026, 11, 27, 0, 0))).toBe("1 new like since yesterday");
  expect(newLikesLine(2, at(2026, 11, 26, 23, 59))).toBe("2 new likes since December 26");
  expect(newLikesLine(2, at(2025, 11, 27, 12, 0))).toBe("2 new likes since December 27, 2025");
  // New Year's Eve is still yesterday.
  expect(newLikesLine(2, at(2026, 11, 31, 20, 0), at(2027, 0, 1, 9, 0))).toBe("2 new likes since yesterday");
});

it.each([
  ["Pacific/Kiritimati", "since yesterday"],
  ["Asia/Tokyo", "since you last looked"],
  ["UTC", "since yesterday"],
  ["America/Los_Angeles", "since yesterday"],
])("goes by the day where the player is: %s", (zone, words) => {
  vi.stubEnv("TZ", zone);
  const [then, now] = [Date.UTC(2026, 5, 9, 16, 0), Date.UTC(2026, 5, 10, 11, 0)];
  const day = (ms: number): string => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(ms);
  expect(new Date(then).toLocaleDateString("en-CA"), "the test runs in this zone").toBe(day(then));
  expect(newLikesLine(2, then, now)).toBe(`2 new likes ${words}`);
});

it("counts days right over a change of the clocks", () => {
  vi.stubEnv("TZ", "Europe/Berlin");
  // 23 hours and 25 hours long.
  expect(newLikesLine(1, Date.UTC(2026, 2, 28, 23, 30), Date.UTC(2026, 2, 29, 22, 30))).toContain("since yesterday");
  expect(newLikesLine(1, Date.UTC(2026, 9, 24, 22, 30), Date.UTC(2026, 9, 25, 22, 45))).toContain("since you last");
});

it("shows nothing and sends nothing while the server says nothing about it", () => {
  const news = start();
  news.update([]);
  news.look(["home"]);
  expect([news.line("home"), news.news(), dot, sent]).toEqual([null, [], false, []]);
});

it("keeps the line until the window closes, while the dot goes at the look", () => {
  const news = start();
  news.update([home(7, 5, 24 * HOUR)]);
  expect(dot).toBe(true);
  expect(news.line("home")).toBe("2 new likes since yesterday");
  news.look(["home"]);
  expect(sent).toEqual([[{ roomId: "home", count: 7 }]]);
  expect(dot).toBe(false);
  news.update([home(7, 7, 0)]);
  expect(news.line("home")).toBe("2 new likes since yesterday");
  // One more while it is open: the same line goes up, and that look is told too.
  news.update([home(8, 7, 0)]);
  expect(dot).toBe(true);
  expect(news.line("home")).toBe("3 new likes since yesterday");
  news.look(["home"]);
  expect(sent.at(-1)).toEqual([{ roomId: "home", count: 8 }]);
  // Taken back, it is not counted any more.
  news.update([home(6, 8, 0)]);
  expect(news.line("home")).toBe("1 new like since yesterday");
  news.update([home(5, 6, 0)]);
  expect(news.line("home")).toBeNull();
  news.windowClosed();
  news.update([home(8, 8, 0)]);
  expect([news.line("home"), dot]).toEqual([null, false]);
});

it("does not bring the dot back for a list that was on its way", () => {
  const news = start();
  news.update([home(7, 5)]);
  news.look(["home"]);
  news.windowClosed();
  news.update([home(7, 5)]);
  expect([dot, news.line("home")]).toEqual([false, null]);
  // One like fewer in the meantime is no news either, one more is.
  news.update([home(6, 5)]);
  expect(dot).toBe(false);
  news.update([home(7, 6, 0)]);
  expect(news.line("home")).toBe("1 new like since you last looked");
});

it("tells the server again when the look was lost on the way", () => {
  const news = start();
  news.update([home(7, 5)]);
  news.look(["home"]);
  news.update([home(7, 5)]);
  news.look(["home"]);
  expect(sent).toHaveLength(2);
  news.update([home(7, 7, 0)]);
  news.look(["home"]);
  expect(sent).toHaveLength(2);
});

it("tells a look at nothing new once for each time the window is open, and none for a room without likes", () => {
  const news = start();
  news.update([home(7, 7, 24 * HOUR), home(0, 0, null, "empty")]);
  news.look(["home", "empty"]);
  news.look(["home", "empty"]);
  expect(sent).toEqual([[{ roomId: "home", count: 7 }]]);
  news.windowClosed();
  news.look(["home", "empty"]);
  expect(sent).toHaveLength(2);
});

it("lists the rooms with news, and keeps a seen one until the window closes", () => {
  const news = start();
  news.update([home(7, 5), home(3, 3, null, "attic"), home(1, 0, null, "den")]);
  news.look(["den"]);
  expect(news.news()).toEqual([
    { id: "home", line: "2 new likes", unread: true },
    { id: "den", line: "1 new like", unread: false },
  ]);
  news.windowClosed();
  expect(news.news().map((r) => r.id)).toEqual(["home"]);
});

it("counts as a look only what is on the screen", () => {
  let seen: (entries: { target: Element; intersectionRatio: number }[]) => void = () => {};
  const observed: Element[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(fn: typeof seen) {
        seen = fn;
      }
      observe(el: Element): void {
        observed.push(el);
      }
      disconnect(): void {
        observed.length = 0;
      }
    }
  );
  const news = start();
  news.update([home(7, 5), home(3, 1, null, "attic")]);
  const a = document.createElement("div");
  const b = document.createElement("div");
  const c = document.createElement("div");
  news.watch(a, "home");
  news.watch(b, "attic");
  news.watch(c, "not mine");
  expect(observed).toEqual([a, b]);
  seen([{ target: a, intersectionRatio: 1 }, { target: b, intersectionRatio: 0.3 }]);
  expect(sent).toEqual([[{ roomId: "home", count: 7 }]]);
  expect(dot).toBe(true);
  news.unwatch();
  expect(observed).toEqual([]);
  seen([{ target: b, intersectionRatio: 1 }]);
  expect(sent).toHaveLength(1);
  vi.unstubAllGlobals();
});
