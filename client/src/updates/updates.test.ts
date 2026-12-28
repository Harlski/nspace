import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectUpdates, updateSummary, type GameUpdate } from "./collect.js";
import { GAME_UPDATES, PATCHNOTES_UPDATES } from "./data.js";
import { createForumPanel } from "../forum/panel.js";
import { markUpdateSeen, shouldShowSplash, turnSplashOff } from "./seen.js";
import { openUpdate } from "./viewer.js";

const dir = (v: string): string => `../../../patchnote/versions/${v}/cards/`;

describe("collectUpdates", () => {
  it("puts the newest release first and leaves out cards without a picture", () => {
    const list = { date: "2026-12-24", cards: [{ file: "a.webp", title: "A", line: "x" }, { file: "gone.webp", title: "B" }] };
    const got = collectUpdates(
      { [`${dir("0.9.1")}cards.json`]: list, [`${dir("0.13.0")}cards.json`]: list, [`${dir("0.14.0")}cards.json`]: { cards: [] } },
      { [`${dir("0.9.1")}a.webp`]: "/a1", [`${dir("0.13.0")}a.webp`]: "/a2" },
      "game"
    );
    expect(got.map((u) => u.version)).toEqual(["0.13.0", "0.9.1"]);
    expect(got[0]!.cards).toEqual([{ id: "a", src: "/a2", title: "A", line: "x" }]);
  });

  it("keeps admin work out of the game and on the patch notes page", () => {
    const cards = [
      { file: "all.webp", title: "All", in: "patchnotes" },
      { file: "players.webp", title: "Players", in: "game" },
      { file: "new.webp", title: "New" },
      { file: "admin.webp", title: "Admin", in: "patchnotes" },
    ];
    const lists = { [`${dir("1.0.0")}cards.json`]: { cards }, [`${dir("1.0.1")}cards.json`]: { cards: [cards[3]] } };
    const images = Object.fromEntries(
      ["1.0.0", "1.0.1"].flatMap((v) => cards.map((c) => [dir(v) + c.file, `/${c.file}`]))
    );
    const titles = (place: "game" | "patchnotes"): string[] =>
      collectUpdates(lists, images, place).map((u) => `${u.version} ${u.cards.map((c) => c.title).join(",")}`);
    expect(titles("game")).toEqual(["1.0.0 Players,New"]);
    expect(titles("patchnotes")).toEqual(["1.0.1 Admin", "1.0.0 All,New,Admin"]);
  });

  it("shows no admin pages of 0.13.0 in the game", () => {
    const of = (list: GameUpdate[]): string[] => list.find((u) => u.version === "0.13.0")!.cards.map((c) => c.title);
    expect(of(GAME_UPDATES)).toEqual(["What's new in 0.13.0", "Room Warp", "See who's online", "Clearer game invites"]);
    expect(of(PATCHNOTES_UPDATES)).toContain("Admin pages");
  });

  it("finds a picture for every card in the repository", () => {
    expect(GAME_UPDATES.length).toBeGreaterThan(0);
    for (const u of GAME_UPDATES) {
      expect(u.date).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(updateSummary(u)).not.toBe("");
    }
  });
});

describe("splash", () => {
  beforeEach(() => localStorage.clear());

  it("shows once for each release", () => {
    expect(shouldShowSplash("0.13.0")).toBe(true);
    markUpdateSeen("0.13.0");
    expect(shouldShowSplash("0.13.0")).toBe(false);
    markUpdateSeen("0.11.0"); // reading an old one changes nothing
    expect(shouldShowSplash("0.13.0")).toBe(false);
    expect(shouldShowSplash("0.13.1")).toBe(true);
  });

  it("stays away for good once turned off", () => {
    turnSplashOff();
    expect(shouldShowSplash("9.0.0")).toBe(false);
  });

  it("offers to turn it off only as a splash, and steps through the cards", () => {
    const update: GameUpdate = {
      version: "0.13.0",
      date: null,
      cards: [
        { id: "one", src: "/1", title: "One", line: "" },
        { id: "two", src: "/2", title: "Two", line: "" },
      ],
    };
    openUpdate(update, { parent: document.body });
    expect(document.querySelector(".gu input")).toBeNull();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(document.querySelector<HTMLImageElement>(".gu__card")!.alt).toBe("Two");
    openUpdate(update, { parent: document.body, splash: true });
    expect(document.querySelectorAll(".gu")).toHaveLength(1);
    document.querySelector<HTMLInputElement>(".gu input")!.checked = true;
    document.querySelector<HTMLButtonElement>(".gu__done")!.click();
    expect(document.querySelector(".gu")).toBeNull();
    expect(shouldShowSplash("0.13.1")).toBe(false);
  });
});

describe("forum dot for a new update", () => {
  let panel: ReturnType<typeof createForumPanel>;
  let menuUnread = false;
  const badge = (): HTMLElement => document.querySelector<HTMLElement>(".fm-badge")!;
  const updatesTab = (): HTMLElement => document.querySelector<HTMLElement>(".fm-tab--updates")!;

  beforeEach(() => {
    localStorage.clear();
    turnSplashOff();
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    const buttonSlot = document.body.appendChild(document.createElement("div"));
    panel = createForumPanel({
      parent: document.body,
      buttonSlot,
      openPrivate: () => {},
      openUpdate: () => {},
      openProfile: () => {},
    });
    panel.onUnreadChange((unread) => (menuUnread = unread));
  });
  afterEach(() => {
    panel.destroy();
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  });

  it("shows with the splash turned off, and goes once the Updates tab was opened", () => {
    expect(badge().hidden).toBe(true); // not signed in
    panel.setToken("t");
    expect(badge().hidden).toBe(false);
    expect(menuUnread).toBe(true);
    panel.open();
    expect(updatesTab().getAttribute("aria-selected")).toBe("true");
    expect(document.querySelectorAll(".fm-update[data-unread]").length).toBeGreaterThan(0);
    expect(updatesTab().hasAttribute("data-unread")).toBe(false);
    expect(badge().hidden).toBe(true);
    expect(menuUnread).toBe(false);
  });

  it("goes when the newest cards were seen elsewhere, not when old ones were", () => {
    panel.setToken("t");
    markUpdateSeen("0.0.1");
    expect(badge().hidden).toBe(false);
    markUpdateSeen(GAME_UPDATES[0]!.version);
    expect(badge().hidden).toBe(true);
    expect(menuUnread).toBe(false);
  });
});
