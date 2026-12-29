import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../packages/i18n/src/locales/en.json";
import type { AtlasMessage, AtlasRoom } from "./atlasTypes.js";
import type { WorldHost } from "./shared.js";

vi.mock("@nspace/i18n", () => ({
  t: (id: string, v: Record<string, unknown> = {}) => `${(en as Record<string, string>)[id] ?? `MISSING ${id}`} ${Object.values(v).join(" ")}`.trim(),
  getSharedTranslator: () => ({ getLocale: () => "en", subscribe: () => () => {} }),
}));
vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));
const previews = vi.hoisted(() => ({ want: vi.fn(), pause: vi.fn(), dispose: vi.fn(), keepOnly: vi.fn(), get: () => null }));
vi.mock("./atlasPreviews.js", () => ({ AtlasPreviews: vi.fn(() => previews), previewLimit: () => 48 }));

import { ago, createAtlas } from "./atlas.js";

const room = (id: string, more: Partial<AtlasRoom> = {}): AtlasRoom => ({
  id, name: `Room ${id}`, kind: "player", ownerAddress: null, ownerName: "Ada", width: 12, depth: 12,
  hueDeg: null, neutral: null, likes: 0, preview: true, slot: 0, builtAt: null, links: [], ...more,
});
const map = (more: Partial<Extract<AtlasMessage, { type: "atlas" }>> = {}): AtlasMessage => ({
  type: "atlas",
  rooms: [room("chamber", { name: "Hub", kind: "core", slot: null, links: ["a"] }), room("a", { slot: 0 }), room("b", { slot: 1, name: "Château <b>" })],
  more: 0, visited: ["chamber"], saved: [], here: "chamber", guest: false, serverNow: Date.now(),
  live: [{ id: "a", players: 3, activities: [{ kind: "tag", phase: "open", players: 1 }] }],
  ...more,
});

describe("world map window", () => {
  let host: WorldHost & { sent: object[]; online: boolean };
  let atlas: ReturnType<typeof createAtlas>;
  const $ = (q: string) => document.querySelector<HTMLElement>(q)!;
  const rows = () => [...document.querySelectorAll<HTMLElement>(".atlas__row")].map((r) => r.dataset.room);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    host = {
      sent: [], online: true, parent: document.body, game: null as never,
      self: () => "NQ1", token: () => "t",
      send(m) { if (this.online) host.sent.push(m); return host.online; },
      toast: vi.fn(), join: vi.fn(), follow: vi.fn(), opened: vi.fn(), closed: vi.fn(),
    };
    atlas = createAtlas(host);
  });
  afterEach(() => {
    atlas.dispose();
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const show = (m = map()) => {
    atlas.open();
    atlas.receive(m as never);
  };

  it("asks once, closes once and tells the server that nobody is looking", () => {
    show();
    atlas.open();
    atlas.close();
    atlas.close();
    expect(host.sent).toEqual([{ type: "atlasOpen" }, { type: "atlasClose" }]);
    expect(host.opened).toHaveBeenCalledTimes(1);
    expect(host.closed).toHaveBeenCalledTimes(1);
    expect($(".atlas")).toBeNull();
    // A late answer must not open anything.
    atlas.receive(map() as never);
    expect($(".atlas")).toBeNull();
  });

  it("lists every island as a button, busy ones first, and searches without accents", () => {
    show();
    expect(rows()).toEqual(["a", "chamber", "b"]);
    expect($(".atlas__stats").textContent).toContain("explored 1 3");
    expect(document.querySelector(".atlas__row-name b"), "names are text, not HTML").toBeNull();
    const search = $(".atlas__search") as HTMLInputElement;
    search.value = "CHATEAU ada";
    search.dispatchEvent(new Event("input"));
    vi.advanceTimersByTime(200);
    expect(rows()).toEqual(["b"]);
  });

  it("filters, says so on the map, and a tap there takes the filter away", () => {
    show(map({ saved: ["b"] }));
    const pick = $(".atlas__filter") as HTMLSelectElement;
    expect([...pick.options].map((o) => o.textContent)).toContain("Saved (1)");
    expect($(".atlas__filtered").hidden).toBe(true);
    pick.value = "saved";
    pick.dispatchEvent(new Event("change"));
    expect(rows()).toEqual(["b"]);
    expect($(".atlas__filtered").textContent).toContain("Saved");
    $(".atlas__filtered").click();
    expect(rows()).toHaveLength(3);
    expect(pick.value).toBe("all");
  });

  it("goes from the map to the list or the room and back, one step at a time, and then closes", () => {
    show();
    const root = $(".atlas");
    const seen = () => [$(".atlas__stage"), $(".atlas__list"), $(".atlas__card")].map((e) => !e.hidden);
    const back = $(".gw__back");
    expect([root.dataset.step, back.hidden, ...seen()]).toEqual(["map", true, true, false, false]);
    $(".atlas__list-button").click();
    expect([root.dataset.step, back.hidden, ...seen()]).toEqual(["list", false, false, true, false]);
    // An island from the list is shown where it is, with a line about it below the map.
    $('[data-room="a"]').click();
    expect([root.dataset.step, back.hidden, ...seen()]).toEqual(["map", true, true, false, false]);
    expect($(".atlas__about").hidden).toBe(false);
    expect($(".atlas__about").textContent).toContain("Room a");
    $(".atlas__about").click();
    expect([root.dataset.step, back.hidden, ...seen()]).toEqual(["room", false, false, false, true]);
    expect($(".gw__title").textContent).toBe("Room a");
    back.click();
    expect(root.dataset.step).toBe("map");
    $(".gw__close").click();
    // The list button has the same look.
    expect(root.dataset.step).toBe("list");
    $(".gw__close:not(.atlas__list-button)").click();
    expect($(".atlas")).toBeNull();
  });

  it("has the map and the list side by side on a large screen", () => {
    Object.defineProperty(document.body, "clientWidth", { configurable: true, value: 1280 });
    try {
      show();
      expect($(".atlas").classList.contains("atlas--wide")).toBe(true);
      expect([$(".atlas__stage").hidden, $(".atlas__list").hidden, $(".atlas__list-button").hidden, $(".gw__back").hidden]).toEqual([false, false, true, true]);
      $('[data-room="b"]').click();
      expect([$(".atlas__stage").hidden, $(".atlas__list").hidden, $(".atlas__card").hidden, $(".gw__back").hidden]).toEqual([false, true, false, false]);
      expect($(".gw__title").textContent).toBe("World map");
      $(".gw__back").click();
      expect([$(".atlas__list").hidden, $(".atlas__card").hidden]).toEqual([false, true]);
    } finally {
      delete (document.body as { clientWidth?: number }).clientWidth;
    }
  });

  it("offers a game nobody is playing without calling it news", () => {
    show(map({ live: [{ id: "b", players: 0, activities: [{ kind: "event", phase: "available", players: 0, titles: { en: "Treasure hunt" } }] }] }));
    expect(rows(), "after the main places").toEqual(["chamber", "b", "a"]);
    expect($('[data-room="b"]').textContent).toMatch(/play it here.*Treasure hunt/);
    expect($(".atlas__stats").textContent).toContain("no games");
    const pick = $(".atlas__filter") as HTMLSelectElement;
    pick.value = "games";
    pick.dispatchEvent(new Event("change"));
    expect(rows()).toEqual(["b"]);
  });

  it("shows a room and travels there through the host, with the map closed first", () => {
    show();
    ($('[data-room="a"]')).click();
    $(".atlas__about").click();
    expect($(".atlas__card").hidden).toBe(false);
    expect($(".atlas__facts").textContent).toContain("players wanted");
    expect($(".atlas__ways").textContent).toContain("Hub");
    host.join = vi.fn(() => expect($(".atlas")).toBeNull());
    ($(".atlas__go")).click();
    expect(host.join).toHaveBeenCalledWith("a");
  });

  it("does not offer to go where you are, or anywhere for a guest", () => {
    show();
    ($('[data-room="chamber"]')).click();
    expect($(".atlas__go").hidden).toBe(true);
    atlas.receive(map({ guest: true, visited: [] }) as never);
    ($('[data-room="a"]')).click();
    $(".atlas__about").click();
    expect($(".atlas__go").hidden).toBe(true);
    expect($(".atlas__save").hidden).toBe(true);
  });

  it("saves what the server confirms, not what was pressed", () => {
    show();
    ($('[data-room="b"]')).click();
    $(".atlas__about").click();
    ($(".atlas__save")).click();
    expect(host.sent.at(-1)).toEqual({ type: "atlasSave", roomId: "b", saved: true });
    expect($(".atlas__save").getAttribute("aria-pressed")).toBe("false");
    atlas.receive({ type: "atlasSaved", roomId: "b", saved: true, ok: true } as never);
    expect($(".atlas__save").getAttribute("aria-pressed")).toBe("true");
    atlas.receive({ type: "atlasSaved", roomId: "b", saved: true, ok: false, reason: "busy" } as never);
    expect(host.toast).toHaveBeenCalledTimes(1);
  });

  it("follows live news, and keeps the keyboard where it was", () => {
    show();
    ($('[data-room="b"]')).focus();
    atlas.receive({ type: "atlasLive", here: "b", live: [{ id: "b", players: 9, activities: [] }] } as never);
    expect(rows()[0]).toBe("b");
    expect((document.activeElement as HTMLElement).dataset.room).toBe("b");
    expect($(".atlas__stats").textContent).toContain("explored 2 3");
  });

  it("drops the open card when its room leaves the map", () => {
    show();
    ($('[data-room="b"]')).click();
    $(".atlas__about").click();
    atlas.receive(map({ rooms: [room("chamber", { slot: null })], live: [] }) as never);
    expect($(".atlas__card").hidden).toBe(true);
    expect($(".atlas").dataset.step).toBe("map");
  });

  it("says so when there is no answer, and asks again after a reconnect", () => {
    host.online = false;
    atlas.open();
    expect($(".atlas__status").textContent).toContain("not connected");
    host.online = true;
    atlas.receive({ type: "welcome" } as never);
    expect(host.sent).toEqual([{ type: "atlasOpen" }]);
    vi.advanceTimersByTime(9_000);
    expect($(".atlas__status").textContent).toContain("did not load");
    ($(".atlas__status button")).click();
    atlas.receive(map() as never);
    expect($(".atlas__status").hidden).toBe(true);
  });

  it("has a text for everything it can say", () => {
    show(map({ live: (["tag", "soccer", "community", "maze", "gold", "event"] as const).map((kind) => ({ id: "a", players: 1, activities: [{ kind, phase: "live" as const, players: 2 }, { kind, phase: "available" as const, players: 0 }] })) }));
    for (const r of ["a", "b", "chamber"]) {
      ($(`[data-room="${r}"]`)).click();
      expect($(".atlas").outerHTML).not.toContain("MISSING");
    }
  });

  it("forgets everything when the map is closed to this player", () => {
    show();
    atlas.reset();
    expect($(".atlas")).toBeNull();
    atlas.open();
    expect(rows()).toEqual([]);
    expect($(".atlas__status").hidden).toBe(false);
  });
});

it("says how long ago something was built", () => {
  const now = 1_800_000_000_000;
  expect(ago(now - 5_000, now, "en")).toBe("1 minute ago");
  expect(ago(now - 3 * 86_400_000, now, "en")).toBe("3 days ago");
  expect(ago(now + 5_000, now, "en")).toBe("1 minute ago");
});
