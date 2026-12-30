import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { createPlayerMenu, playerMenuItemLabelsForMode } from "./playerMenu.js";

beforeEach(() => {
  setSharedTranslator(createTranslator("en"));
});

describe("playerMenuItemLabelsForMode", () => {
  it("lists full-player navigation items (Shop replaces Profile)", () => {
    expect(playerMenuItemLabelsForMode(false)).toEqual([
      "Wardrobe",
      "Shop",
      "Bag",
      "Achievements",
      "Rooms",
      "Forum",
      "Sound",
      "Language",
      "Privacy",
      "Return to Hub",
      "Logout",
    ]);
  });

  it("lists guest navigation items (no Shop, keeps Profile)", () => {
    expect(playerMenuItemLabelsForMode(true)).toEqual([
      "Profile",
      "Get a Wallet",
      "Sound",
      "Language",
      "Return to Hub",
      "Leave",
    ]);
  });

  it("renames Return to Hub after a teleporter hop", () => {
    expect(
      playerMenuItemLabelsForMode(false, true, false, false, false, false, true)
    ).toContain("Return to last room");
  });

  it("hides Return to Hub while already in the Hub", () => {
    expect(playerMenuItemLabelsForMode(false, false)).toEqual([
      "Wardrobe",
      "Shop",
      "Bag",
      "Achievements",
      "Rooms",
      "Forum",
      "Sound",
      "Language",
      "Privacy",
      "Logout",
    ]);
  });

  it("surfaces Leave the Shaper at the top while inside The Shaper", () => {
    expect(playerMenuItemLabelsForMode(false, true, true)).toEqual([
      "Leave the Shaper",
      "Wardrobe",
      "Shop",
      "Bag",
      "Achievements",
      "Rooms",
      "Forum",
      "Sound",
      "Language",
      "Privacy",
      "Return to Hub",
      "Logout",
    ]);
  });

  it("does not surface Leave the Shaper for guests", () => {
    expect(playerMenuItemLabelsForMode(true, true, true)).toEqual([
      "Profile",
      "Get a Wallet",
      "Sound",
      "Language",
      "Return to Hub",
      "Leave",
    ]);
  });

  it("hides Rooms and Return to Hub while Tag Room Lock is on", () => {
    expect(playerMenuItemLabelsForMode(false, true, false, false, false, true)).toEqual([
      "Wardrobe",
      "Shop",
      "Bag",
      "Achievements",
      "Forum",
      "Sound",
      "Language",
      "Privacy",
      "Logout",
    ]);
  });
});

describe("createPlayerMenu in the Bottom Bar", () => {
  function mount() {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const menu = createPlayerMenu(host);
    const listed = () =>
      [...menu.root.querySelectorAll<HTMLElement>("[data-player-menu-item]")].map(
        (el) => el.dataset.playerMenuItem
      );
    const inBar = () =>
      [...menu.root.querySelectorAll<HTMLElement>("[data-player-menu-bar-item]")]
        .filter((el) => !el.hidden)
        .map((el) => el.dataset.playerMenuBarItem);
    return { menu, listed, inBar, cleanup: () => host.remove() };
  }

  it("shows destinations in the bar and only the rest in the menu when there is room", () => {
    const { menu, listed, inBar, cleanup } = mount();
    menu.setDensity("full");
    menu.open();
    expect(inBar()).toEqual(["rooms", "bag", "wardrobe", "shop", "achievements"]);
    expect(listed()).toEqual(["sound", "language", "privacy", "return-to-hub", "logout"]);
    // Every row has a drawn icon (Language has its flag).
    expect(menu.root.innerHTML).not.toContain("undefined");
    cleanup();
  });

  it("has only what a guest of the Arcade can use", () => {
    const { menu, listed, inBar, cleanup } = mount();
    menu.setGuestMode(true, true);
    menu.open();
    expect(listed().slice(0, 3)).toEqual(["get-wallet", "sound", "language"]);
    expect([listed().includes("rooms"), listed().includes("logout"), inBar()]).toEqual([false, false, []]);
    cleanup();
  });

  it("keeps only the Bag in the bar when compact and lists everything else", () => {
    const { menu, listed, inBar, cleanup } = mount();
    menu.setDensity("compact");
    menu.open();
    expect(inBar()).toEqual(["bag"]);
    expect(listed()).toEqual([
      "wardrobe",
      "shop",
      "achievements",
      "rooms",
      "forum",
      "sound",
      "language",
      "privacy",
      "return-to-hub",
      "logout",
    ]);
    expect(document.documentElement.classList.contains("nspace-player-drawer-open")).toBe(true);
    menu.close();
    expect(document.documentElement.classList.contains("nspace-player-drawer-open")).toBe(false);
    cleanup();
  });

  it("leaves the closed list alone and builds it from the latest state when it opens", () => {
    const { menu, listed, inBar, cleanup } = mount();
    menu.setDensity("compact");
    const list = menu.root.querySelector(".player-menu__list")!;
    const built = vi.spyOn(list, "appendChild");
    menu.setReturnToHubVisible(false);
    menu.setInShaper(true);
    menu.setRoomNavLocked(true);
    menu.setRoomNavLocked(false);
    menu.setForumUnread(true);
    expect(built).not.toHaveBeenCalled();
    expect(inBar()).toEqual(["bag"]);

    menu.open();
    expect(listed()).toEqual([
      "return-from-shaper",
      "wardrobe",
      "shop",
      "achievements",
      "rooms",
      "forum",
      "sound",
      "language",
      "privacy",
      "logout",
    ]);
    expect(menu.root.querySelector(".player-menu__item--unread")).not.toBeNull();

    // While it is open, a room change still shows at once.
    menu.setInShaper(false);
    menu.setReturnToHubVisible(true);
    expect(listed()).not.toContain("return-from-shaper");
    expect(listed()).toContain("return-to-hub");
    cleanup();
  });

  it("puts nothing in the bar for guests and drops Rooms while room travel is locked", () => {
    const { menu, inBar, cleanup } = mount();
    menu.setDensity("icons");
    menu.setRoomNavLocked(true);
    expect(inBar()).toEqual(["bag", "wardrobe", "shop", "achievements"]);
    menu.setGuestMode(true);
    expect(inBar()).toEqual([]);
    cleanup();
  });

  it("lists friends, homes, the World map and experiences while they are open to this player", () => {
    const { menu, listed, cleanup } = mount();
    menu.setDensity("compact");
    menu.open();
    const world = () => listed().filter((id) => ["friends", "homes", "atlas", "courses"].includes(id!));
    expect(world()).toEqual([]);
    menu.setWorldFeatures({ friends: true, homes: false, atlas: true, courses: true, hall: false });
    expect(world()).toEqual(["friends", "atlas", "courses"]);
    menu.setFriendRequests(1);
    menu.setWorldFeatures({ friends: false, homes: true, atlas: false, courses: false, hall: false });
    expect(world()).toEqual(["homes"]);
    menu.setWorldFeatures({ friends: false, homes: true, atlas: false, courses: false, hall: true });
    expect(world(), "the hall is behind the same button").toEqual(["homes", "courses"]);
    expect(menu.root.classList.contains("player-menu--requests")).toBe(false);
    cleanup();
  });

  it("shows a pending friend request count and clears it independently of Forum", () => {
    const { menu, cleanup } = mount();
    menu.setDensity("full");
    menu.setWorldFeatures({ friends: true, homes: true, atlas: true, courses: true, hall: false });
    menu.setFriendRequests(2);
    menu.open();
    expect(menu.root.querySelector("[data-player-menu-item=friends]")?.textContent).toBe("Friends (2)");
    expect(menu.root.classList.contains("player-menu--requests")).toBe(true);
    menu.setForumUnread(true);
    menu.setFriendRequests(0);
    expect(menu.root.classList.contains("player-menu--requests")).toBe(false);
    expect(menu.root.classList.contains("player-menu--unread")).toBe(true);
    menu.close();
    cleanup();
  });

  it("runs the action of a bar button", () => {
    const { menu, cleanup } = mount();
    const seen: string[] = [];
    menu.onAction((id) => seen.push(id));
    menu.root.querySelector<HTMLElement>("[data-player-menu-bar-item=shop]")!.click();
    expect(seen).toEqual(["shop"]);
    cleanup();
  });
});

describe("createPlayerMenu long press", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function mountMenu() {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const menu = createPlayerMenu(host);
    let longPressCount = 0;
    menu.onLongPress(() => {
      longPressCount += 1;
    });
    return {
      menu,
      host,
      getLongPressCount: () => longPressCount,
      cleanup: () => host.remove(),
    };
  }

  function longPress(el: HTMLElement, pointerId = 1): void {
    el.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        pointerId,
        pointerType: "touch",
        clientX: 10,
        clientY: 10,
      })
    );
    vi.advanceTimersByTime(500);
  }

  function release(el: HTMLElement, pointerId = 1): void {
    el.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        button: 0,
        pointerId,
        pointerType: "touch",
        clientX: 10,
        clientY: 10,
      })
    );
  }

  it("opens the Action Wheel twice after closing it once", () => {
    vi.useFakeTimers();
    const ctx = mountMenu();
    try {
      longPress(ctx.menu.trigger);
      expect(ctx.getLongPressCount()).toBe(1);
      release(ctx.menu.trigger);

      longPress(ctx.menu.trigger, 2);
      expect(ctx.getLongPressCount()).toBe(2);
    } finally {
      ctx.cleanup();
    }
  });

  it("clears the long-press session when the timer fires without pointerup", () => {
    vi.useFakeTimers();
    const ctx = mountMenu();
    try {
      longPress(ctx.menu.trigger);
      expect(ctx.getLongPressCount()).toBe(1);
      // Pay WebView often skips pointerup - second long-press must still work.
      longPress(ctx.menu.trigger, 2);
      expect(ctx.getLongPressCount()).toBe(2);
    } finally {
      ctx.cleanup();
    }
  });

  it("releases pointer capture when the long press fires", () => {
    vi.useFakeTimers();
    const ctx = mountMenu();
    const releaseCapture = vi.fn();
    ctx.menu.trigger.setPointerCapture = vi.fn();
    ctx.menu.trigger.releasePointerCapture = releaseCapture;
    try {
      ctx.menu.trigger.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          button: 0,
          pointerId: 3,
          pointerType: "touch",
          clientX: 10,
          clientY: 10,
        })
      );
      vi.advanceTimersByTime(500);
      expect(releaseCapture).toHaveBeenCalledWith(3);
    } finally {
      ctx.cleanup();
    }
  });
});
