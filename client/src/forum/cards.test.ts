import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAME_UPDATES } from "../updates/data.js";
import { openUpdate } from "../updates/viewer.js";
import type { ReleaseTopic } from "./api.js";
import { createForumPanel } from "./panel.js";

const UPDATE = GAME_UPDATES.find((u) => u.version === "0.16.0")!;
const THREAD = 7;

/** A small stand-in for the server: one release topic with one comment. */
let topic: ReleaseTopic;
let sent: Array<{ method: string; path: string; body: unknown }>;
let failReact = false;
let admin = false;

const author = { id: "x", name: "Nimiq Space", team: true };
const post = (id: number, first: boolean, body: string) => ({
  id, threadId: THREAD, first, author: first ? author : { id: "y", name: "ann" }, body, createdAt: 1, editedAt: null,
  likes: 0, liked: false, state: "ok", canEdit: false,
});
const thread = {
  id: THREAD, category: "news", title: "What's new in 0.16.0", excerpt: "", author, createdAt: 1, lastPostAt: 1, lastBy: "ann",
  replies: 1, likes: 0, status: null, pinned: false, locked: false, state: "ok", release: "0.16.0", following: false, unread: 0, isNew: false,
};

function answer(method: string, path: string, body: { reaction?: "love" | null; locked?: boolean } | null): unknown {
  if (path === `/threads/${THREAD}` && method === "PATCH") topic.locked = body!.locked!;
  if (path === "/summary") return { me: { id: "me", name: "me" }, admin, blocked: null, notifyNew: true, unread: 0, notices: [], newThreads: { count: 0, latest: null }, suggested: [] };
  if (path === "/releases") return { releases: [{ version: "0.16.0", threadId: THREAD, replies: 1, reactions: 3 }] };
  if (path === "/releases/0.16.0") return structuredClone(topic);
  if (path.startsWith(`/threads/${THREAD}?`)) {
    return { thread: { ...thread, locked: topic.locked }, posts: [post(1, true, "Friends: old text"), post(2, false, "Nice work")], page: 1, pages: 1, firstUnread: null, release: structuredClone(topic) };
  }
  if (path.endsWith("/reaction") && method === "PUT") {
    if (failReact) return null;
    return { counts: body?.reaction ? { love: 3 } : { love: 2 }, mine: body?.reaction ?? null };
  }
  return {};
}

const $ = <T extends HTMLElement>(css: string): T => document.querySelector<T>(css)!;
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0)).then(() => new Promise((r) => setTimeout(r, 0)));
const love = (root = ""): HTMLButtonElement => $(`${root} .cr[data-card="0.16.0/friends"] .cr__btn`);
const commentOn = (card: string, root = ""): HTMLButtonElement => $(`${root} .cr[data-card="0.16.0/${card}"] .cr__comment`);

let panel: ReturnType<typeof createForumPanel>;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  topic = { version: "0.16.0", threadId: THREAD, replies: 1, locked: false, cards: { friends: { counts: { love: 2 }, mine: null } } };
  sent = [];
  failReact = false;
  admin = false;
  Element.prototype.scrollIntoView ??= () => {};
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const path = String(url).split("/api/forum")[1]!;
    const body = init.body ? JSON.parse(String(init.body)) : null;
    if (init.method !== "GET") sent.push({ method: init.method!, path, body });
    const data = answer(init.method!, path, body);
    return new Response(JSON.stringify(data ?? { error: "internal" }), { status: data ? 200 : 500 });
  });
  panel = createForumPanel({
    parent: document.body,
    buttonSlot: document.body.appendChild(document.createElement("div")),
    openPrivate: () => {},
    openUpdate: (update, start) => openUpdate(update, { parent: document.body, start, feedback: panel.feedback }),
    openProfile: () => {},
  });
  panel.setToken("t");
});
afterEach(() => {
  $(".gu__done")?.click();
  panel.destroy();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("reactions on the splash", () => {
  const open = async (start: number): Promise<void> => {
    openUpdate(UPDATE, { parent: document.body, splash: true, start, feedback: panel.feedback });
    await settle();
  };

  it("count, change at once, and can be taken back", async () => {
    await open(1);
    expect(love().textContent).toBe("❤️2");
    love().click();
    expect(love().textContent).toBe("❤️3");
    expect(love().getAttribute("aria-pressed")).toBe("true");
    expect(commentOn("friends").textContent).toBe("Say why");
    await settle();
    love().click();
    await settle();
    expect(sent.filter((s) => s.method === "PUT")).toEqual([
      { method: "PUT", path: "/releases/0.16.0/cards/friends/reaction", body: { reaction: "love" } },
      { method: "PUT", path: "/releases/0.16.0/cards/friends/reaction", body: { reaction: null } },
    ]);
    expect(love().getAttribute("aria-pressed")).toBe("false");
  });

  it("go back when they were not saved", async () => {
    failReact = true;
    await open(1);
    love().click();
    await settle();
    expect(love().textContent).toBe("❤️2");
    expect($(".cr__note").hidden).toBe(false);
  });

  it("are kept while going through the cards", async () => {
    await open(1);
    love().click();
    await settle();
    $("[aria-label='Next card']").click();
    expect($(".cr").dataset.card).toBe("0.16.0/my-home");
    $("[aria-label='Previous card']").click();
    expect(love().getAttribute("aria-pressed")).toBe("true");
  });

  it("stay away when the server does not know the release", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
    openUpdate({ ...UPDATE, version: "9.9.9" }, { parent: document.body, feedback: panel.feedback });
    await settle();
    expect($(".gu__talk").hidden).toBe(true);
    expect(document.querySelector(".gu__card")).not.toBeNull();
  });
});

describe("the topic of a release", () => {
  /** Its row in the Updates tab. Newer releases come above it. */
  const row = (): HTMLElement => [...document.querySelectorAll<HTMLElement>(".fm-update")].find((r) => r.textContent!.includes("0.16.0"))!;
  const openFromUpdates = async (): Promise<void> => {
    panel.open();
    $(".fm-tab--updates").click();
    await settle();
    row().click();
    await settle();
  };

  it("opens from the Updates tab, with its cards in place of the first post", async () => {
    panel.open();
    $(".fm-tab--updates").click();
    await settle();
    expect(row().querySelector(".fm-meta")!.textContent).toContain("1 comment3 reactions");
    row().click();
    await settle();
    expect(document.querySelectorAll(".cl__card")).toHaveLength(UPDATE.cards.length);
    expect([...document.querySelectorAll(".fm-post .fm-body")].map((b) => b.textContent)).toEqual(["Nice work"]);
    expect($(".fm-panel__foot .fm-btn").textContent).toBe("Comment");
  });

  it("starts a comment about the card, once", async () => {
    await openFromUpdates();
    const box = $<HTMLTextAreaElement>(".fm-composer textarea");
    commentOn("friends").click();
    commentOn("friends").click();
    expect(box.value).toBe("> Friends\n\n");
    commentOn("my-home").click();
    expect(box.value).toBe("> Friends\n\n> My home\n\n");
  });

  it("changes together with the viewer on top of it", async () => {
    await openFromUpdates();
    document.querySelectorAll<HTMLButtonElement>(".cl__pic")[1]!.click();
    await settle();
    love(".gu").click();
    await settle();
    expect(love(".cl").textContent).toBe("❤️3");
    expect(love(".cl").getAttribute("aria-pressed")).toBe("true");
  });

  it("is where Comment on the splash leads, ready to write", async () => {
    openUpdate(UPDATE, { parent: document.body, splash: true, start: 1, feedback: panel.feedback });
    await settle();
    commentOn("friends").click();
    await settle();
    expect(document.querySelector(".gu")).toBeNull();
    expect(panel.isOpen()).toBe(true);
    const box = $<HTMLTextAreaElement>(".fm-composer textarea");
    expect(box.value).toBe("> Friends\n\n");
    expect(document.activeElement).toBe(box);
    $("[aria-label='Back']").click();
    await settle();
    expect($(".fm-tab--updates").getAttribute("aria-selected")).toBe("true");
  });

  it("takes reactions but no comments once it is locked", async () => {
    topic.locked = true;
    await openFromUpdates();
    expect($(".fm-panel__foot").textContent).toBe("This topic is locked.");
    expect(document.querySelector(".cr__comment")).toBeNull();
    love().click();
    await settle();
    expect(love().textContent).toBe("❤️3");
    openUpdate(UPDATE, { parent: document.body, splash: true, start: 1, feedback: panel.feedback });
    await settle();
    expect(love(".gu")).not.toBeNull();
    expect(document.querySelector(".gu .cr__comment")).toBeNull();
  });

  it("falls back to the cards alone when the server cannot be asked", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    await openFromUpdates();
    expect(document.querySelector(".gu__card")).not.toBeNull();
  });
});

describe("locking a topic in the game", () => {
  const lock = (): HTMLButtonElement | undefined =>
    [...document.querySelectorAll<HTMLButtonElement>(".fm-thread-head button")].find((b) => /lock/i.test(b.textContent!));
  const open = async (): Promise<void> => {
    panel.setToken("");
    panel.setToken("t");
    await settle();
    panel.feedback.comment(topic, UPDATE.cards[0]!);
    await settle();
  };

  it("is for the team", async () => {
    await open();
    expect(lock()).toBeUndefined();
  });

  it("closes the comments, keeps what the team was writing, and can be undone", async () => {
    admin = true;
    await open();
    const box = (): HTMLTextAreaElement => $(".fm-composer textarea");
    box().value = "Closing this one";
    box().dispatchEvent(new Event("input"));
    expect(lock()!.textContent).toBe("Lock");
    lock()!.click();
    await settle();
    expect(sent.find((s) => s.method === "PATCH")).toEqual({ method: "PATCH", path: `/threads/${THREAD}`, body: { locked: true } });
    expect(lock()!.textContent).toBe("Unlock");
    expect(document.querySelector(".cr__comment")).toBeNull();
    expect(box().value).toBe("Closing this one");
    lock()!.click();
    await settle();
    expect(lock()!.textContent).toBe("Lock");
    expect(commentOn("friends")).not.toBeNull();
  });

  it("says so when it did not work", async () => {
    admin = true;
    await open();
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    lock()!.click();
    await settle();
    expect($(".fm-thread-head + .fm-error").hidden).toBe(false);
    expect(lock()!.disabled).toBe(false);
  });
});
