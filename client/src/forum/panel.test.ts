import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetAccountMemory } from "../auth/accountMemory.js";
import type { ForumSummary, ForumThread } from "./api.js";
import { createForumPanel, type ForumPanel, type ForumRoomLikes } from "./panel.js";

vi.mock("../updates/data.js", () => ({ GAME_UPDATES: [] }));

const topic = (id: number, title: string): ForumThread =>
  ({
    id,
    title,
    category: "general",
    author: { id: "1", name: "Ann" },
    lastBy: "Ann",
    lastPostAt: 1,
    replies: 0,
    state: "ok",
  }) as unknown as ForumThread;

describe("forum panel", () => {
  let parent: HTMLElement;
  let panel: ForumPanel;
  let titles: string[];
  let online: boolean;
  const calls: string[] = [];
  const onRefreshFailed = vi.fn();
  const posts = () => calls.filter((c) => c.startsWith("POST"));
  const rows = () => [...parent.querySelectorAll(".fm-list .fm-row")].map((r) => r.textContent);

  beforeEach(async () => {
    forgetAccountMemory();
    calls.length = 0;
    onRefreshFailed.mockClear();
    titles = ["First"];
    online = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push(`${init.method} ${url.split("/api/forum")[1]}`);
        if (!online) throw new Error("offline");
        const summary = {
          unread: 0,
          notices: [],
          suggested: [],
          newThreads: { count: 1, latest: null },
        } as unknown as ForumSummary;
        const body = url.includes("/threads")
          ? { threads: titles.map((title, i) => topic(i + 1, title)), page: 1, pages: 1 }
          : summary;
        return { ok: true, status: 200, json: async () => body } as Response;
      })
    );
    parent = document.createElement("div");
    document.body.append(parent);
    panel = createForumPanel({
      parent,
      buttonSlot: parent,
      openPrivate: vi.fn(),
      openUpdate: vi.fn(),
      openProfile: vi.fn(),
      onRefreshFailed,
    });
    panel.setToken("token");
    await vi.waitFor(() => expect(calls).toEqual(["GET /summary"]));
    await new Promise((r) => setTimeout(r));
  });
  afterEach(() => {
    panel.destroy();
    parent.remove();
    vi.unstubAllGlobals();
  });

  it("fetches the first list early, without marking anything as seen", async () => {
    panel.soon();
    panel.soon();
    await new Promise((r) => setTimeout(r));
    expect(calls.slice(1)).toEqual(["GET /threads?sort=active"]);
    panel.open();
    expect(rows()[0]).toContain("First");
    await vi.waitFor(() => expect(posts()).toHaveLength(1));
    expect(calls.filter((c) => c.includes("/threads"))).toHaveLength(1);
  });

  it("shows the last list at once and then the new one", async () => {
    panel.open();
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    panel.close();
    titles = ["First, renamed", "Second"];
    panel.open();
    expect(rows()).toHaveLength(1);
    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()[0]).toContain("First, renamed");
  });

  it("keeps the list when the new one fails, and marks nothing as seen", async () => {
    panel.soon();
    await new Promise((r) => setTimeout(r));
    // Something changed since: what we have is not good enough any more.
    panel.onActivity({ newThread: false });
    await new Promise((r) => setTimeout(r));
    online = false;
    panel.open();
    await vi.waitFor(() => expect(onRefreshFailed).toHaveBeenCalledOnce());
    expect(rows()[0]).toContain("First");
    expect(posts()).toEqual([]);
  });

  it("starts empty for the next account", async () => {
    panel.open();
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    panel.close();
    panel.setToken("");
    panel.setToken("other");
    await new Promise((r) => setTimeout(r));
    panel.open();
    expect(rows()).toHaveLength(0);
  });

  describe("with new likes on your rooms", () => {
    let rooms: ReturnType<ForumRoomLikes["rows"]>;
    const source = { watch: vi.fn(), unwatch: vi.fn(), closed: vi.fn(), open: vi.fn() };
    const badge = () => parent.querySelector(".fm-badge")!.textContent;
    const likes = (id: string, line: string, unread = true) => ({ id, name: `Room ${id}`, line, unread });
    const say = (...next: typeof rooms) => {
      rooms = next;
      panel.onRoomLikes();
    };

    beforeEach(() => {
      for (const fn of Object.values(source)) fn.mockClear();
      rooms = [];
      panel.setRoomLikes({ rows: () => rooms, ...source });
    });

    it("counts each room on the button and opens on For you", async () => {
      expect(badge()).toBe("");
      say(likes("a", "2 new likes"), likes("b", "1 new like"));
      expect(badge()).toBe("2");
      panel.open();
      await vi.waitFor(() => expect(source.watch).toHaveBeenCalled());
      expect(rows()).toEqual(["2 new likesYour room Room a", "1 new likeYour room Room b"]);
      expect(source.watch.mock.calls.slice(-2).map(([el, id]) => [el.textContent.slice(0, 5), id])).toEqual([
        ["2 new", "a"],
        ["1 new", "b"],
      ]);
    });

    it("keeps a row that was seen, draws again only for something new, and ends with the panel", async () => {
      say(likes("a", "2 new likes"));
      panel.open();
      await vi.waitFor(() => expect(posts()).toHaveLength(1));
      const row = parent.querySelector("[data-room-likes]");
      const watched = source.watch.mock.calls.length;
      say(likes("a", "2 new likes", false));
      expect(badge()).toBe("");
      expect(rows()).toHaveLength(1);
      expect(source.watch.mock.calls.length, "no second look at the same thing").toBe(watched);
      say(likes("a", "3 new likes"));
      expect(rows()).toEqual(["3 new likesYour room Room a"]);
      expect(parent.querySelector("[data-room-likes]")).toBe(row);
      expect(source.watch.mock.calls.length).toBe(watched + 1);
      expect(source.closed).not.toHaveBeenCalled();
      panel.close();
      expect(source.closed).toHaveBeenCalledOnce();
      say(likes("a", "4 new likes"));
      expect(source.watch.mock.calls.length, "closed: nothing is on the screen").toBe(watched + 1);
    });

    it("leads to the room", async () => {
      say(likes("a", "2 new likes"));
      panel.open();
      parent.querySelector<HTMLElement>("[data-room-likes]")!.click();
      expect(panel.isOpen()).toBe(false);
      expect(source.open).toHaveBeenCalledWith("a");
    });

    it("says nothing to a guest", () => {
      panel.setToken("");
      say(likes("a", "2 new likes"));
      expect(badge()).toBe("");
    });
  });
});
