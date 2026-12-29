import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ServerMessage } from "../net/ws.js";
import type { HomeHereWire, HomesMessage, MyHomeWire } from "./homesTypes.js";
import type { WorldHost } from "./shared.js";

const missing = new Set<string>();
const dir = dirname(fileURLToPath(import.meta.url));
const texts = JSON.parse(readFileSync(join(dir, "../../../packages/i18n/src/locales/en.json"), "utf8")) as Record<string, string>;
vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));
vi.mock("../achievements/localized.js", () => ({ localizedAchievementTitle: (_id: string, title: string) => title }));
vi.mock("./homesDisplay.js", () => ({
  HomeDisplays: class {
    show(): void {}
    dispose(): void {}
  },
}));
vi.mock("./homesScene.js", () => ({ drawScene: vi.fn() }));
vi.mock("@nspace/i18n", () => ({
  t: (key: string, values?: Record<string, unknown>) => {
    if (!(key in texts)) missing.add(key);
    return values?.name ? `${key}|${String(values.name)}` : key;
  },
  getSharedTranslator: () => ({ getLocale: () => "en", subscribe: () => () => {} }),
}));
const { createHomes } = await import("./homes.js");

const ME = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const ANNA = { address: "NQ07 0000 0000 0000 0000 0000 0000 0000 0002", name: "Anna" };
const base: MyHomeWire = {
  home: null,
  rooms: [{ id: "old1", name: "Old room", isPublic: false, knockOnly: true }],
  canCreate: true,
  roomLimit: 3,
  layouts: ["cabin", "garden", "loft"],
  palettes: ["sunny", "sea", "forest", "night"],
  furniture: ["bed", "sofa", "table", "dining", "shelf", "hearth", "kitchen", "plant", "tree", "lamp", "flowers", "bench"],
  trophies: { all: [{ id: "a", title: "First", points: 50 }, { id: "b", title: "Second", points: 10 }], chosen: ["a", "b"], auto: true, max: 5 },
  souvenirs: { all: [{ id: "k", kind: "key", name: "Anna" }, { id: "i", kind: "item", name: "Hat" }], chosen: [], auto: false, max: 6 },
  photos: [{ id: 4, place: "Hub", at: 1 }],
  photosMax: 12,
  canPhoto: false,
  blocked: [ANNA],
  knocks: [],
};
const settled: MyHomeWire = {
  ...base,
  home: {
    roomId: "secret",
    name: "Nest",
    isPublic: true,
    here: true,
    door: "friends",
    codeOpen: false,
    bookOpen: true,
    palette: "sea",
    photo: null,
    displays: { photo: { x: 1, z: 1, dir: 0 } },
    guests: [ANNA],
    visitors: 2,
    notes: 1,
  },
};
const annasHome: HomeHereWire = {
  roomId: "anna1",
  owner: ANNA.address,
  name: "Anna",
  mine: false,
  bookOpen: true,
  notes: 3,
  displays: {},
  photo: { place: "Hub", scene: { w: 1, d: 1, floor: [0], blocks: [], me: [0, 0, 0] } },
  trophies: base.trophies.all,
  souvenirs: base.souvenirs.all,
};

let host: { [K in keyof WorldHost]: WorldHost[K] } & { send: ReturnType<typeof vi.fn>; toast: ReturnType<typeof vi.fn>; opened: ReturnType<typeof vi.fn>; closed: ReturnType<typeof vi.fn> };
let homes: ReturnType<typeof createHomes>;
const from = (msg: Record<string, unknown>): void => homes.receive({ type: "homes", ...msg } as unknown as HomesMessage as unknown as ServerMessage);
const $ = <T extends HTMLElement = HTMLButtonElement>(key: string): T | null => document.querySelector<T>(`[data-key="${key}"]`);
const sent = (a: string): Record<string, unknown>[] =>
  host.send.mock.calls.map(([m]) => m as Record<string, unknown>).filter((m) => m.a === a);
const back = (): void => document.querySelector<HTMLButtonElement>(".cwh .gw__back")!.click();
const cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(".cwh-card")];

beforeEach(() => {
  vi.useFakeTimers();
  document.body.replaceChildren();
  host = {
    parent: document.body,
    game: {} as WorldHost["game"],
    self: () => ME,
    token: () => "",
    send: vi.fn(() => true),
    toast: vi.fn(),
    join: vi.fn(),
    follow: vi.fn(),
    opened: vi.fn(),
    closed: vi.fn(),
  };
  homes = createHomes(host);
});
afterEach(() => {
  homes.dispose();
  vi.useRealTimers();
});

it("offers a starter home, or a room the player already has", () => {
  homes.open();
  expect(sent("state")).toHaveLength(1);
  from({ op: "state", me: base });
  $("layout:homes.layout.loft")!.click();
  $("palette:homes.palette.night")!.click();
  $("homes.moveIn")!.click();
  expect(sent("create")).toEqual([{ type: "homes", a: "create", layout: "loft", palette: "night", name: "homes.namePlaceholder" }]);
  expect($("homes.moveIn")!.disabled).toBe(true);
  $("use:old1")!.click();
  expect(sent("use")[0]!.roomId).toBe("old1");
  from({ op: "notice", key: "ready", tone: "ok" });
  expect(host.closed).toHaveBeenCalledTimes(1);
});

it("deletes, blocks and shows out only on a second press", () => {
  homes.open();
  from({ op: "state", me: settled });
  $(`out:${ANNA.address}`)!.click();
  expect(sent("showOut")).toHaveLength(0);
  $(`out:${ANNA.address}`)!.click();
  expect(sent("showOut")).toHaveLength(1);
  $("tab:photos")!.click();
  $("pick:4")!.click();
  $("photo:4")!.click();
  // One step back forgets the first press.
  back();
  $("tab:photos")!.click();
  $("pick:4")!.click();
  $("photo:4")!.click();
  expect(sent("dropPhoto")).toHaveLength(0);
});

it("keeps a half-written note when something else arrives", () => {
  from({ op: "here", home: annasHome });
  document.querySelector<HTMLButtonElement>(".cwh-bar__book")!.click();
  from({ op: "book", owner: ANNA.address, notes: [{ id: 1, ...ANNA, text: "<b>Hi</b>", at: 1, canErase: false }], open: true, canSign: true });
  expect(document.querySelector(".cwh__note b")).toBeNull();
  const area = $<HTMLTextAreaElement>("note")!;
  area.focus();
  area.value = "Lovely";
  area.dispatchEvent(new Event("input"));
  from({ op: "here", home: { ...annasHome, notes: 4 } });
  expect(document.activeElement).toBe($("note"));
  expect($<HTMLTextAreaElement>("note")!.value).toBe("Lovely");
  $("homes.signBook")!.click();
  expect(sent("sign")[0]).toMatchObject({ address: ANNA.address, text: "Lovely" });
});

it("knocks, waits and walks in", () => {
  homes.openPlayer(ANNA.address);
  from({ op: "card", ...ANNA, state: "knock", waitingMs: 0, show: false });
  $("homes.knock")!.click();
  from({ op: "waiting", ...ANNA, msLeft: 60_000 });
  // The window shows it; without the window a card does.
  expect(cards()).toHaveLength(0);
  expect($("homes.knock")).toBeNull();
  homes.close();
  expect(cards()).toHaveLength(1);
  from({ op: "answer", ...ANNA, open: true, msLeft: 120_000 });
  expect(cards()).toHaveLength(1);
  cards()[0]!.querySelector("button")!.click();
  expect(sent("enter")[0]!.address).toBe(ANNA.address);
  expect(cards()).toHaveLength(0);
});

it("shows a knock over the game and lets it run out", () => {
  from({ op: "knock", ...ANNA, msLeft: 60_000 });
  expect(cards()).toHaveLength(1);
  vi.advanceTimersByTime(61_000);
  expect(cards()).toHaveLength(0);
  from({ op: "knock", ...ANNA, msLeft: 60_000 });
  cards()[0]!.querySelector("button")!.click();
  expect(sent("answer")).toEqual([{ type: "homes", a: "answer", address: ANNA.address, open: true }]);
});

it("leaves nothing behind", () => {
  homes.open();
  homes.dispose();
  expect(host.closed).toHaveBeenCalledTimes(1);
  expect(document.body.children).toHaveLength(0);
  homes = createHomes(host);
});

it("has a text for everything it can show", () => {
  homes.open();
  from({ op: "state", me: base });
  from({ op: "state", me: { ...base, canCreate: false } });
  from({ op: "state", me: settled });
  for (const tab of ["door", "walls", "furniture", "photos", "move", "book"]) {
    $(`tab:${tab}`)!.click();
    if (tab !== "book") back();
  }
  from({ op: "book", owner: ME, notes: [{ id: 1, ...ANNA, text: "Hi", at: 1, canErase: true }], open: true, canSign: true });
  from({ op: "book", owner: ME, notes: [], open: true, canSign: true });
  back();
  $("tab:furniture")!.click();
  for (let i = 0; i < 4; i++) $("turn")!.click();
  from({ op: "here", home: annasHome });
  for (const state of ["in", "knock", "closed", "away", "none", "here"]) {
    homes.openPlayer(ANNA.address);
    from({ op: "card", ...ANNA, state, waitingMs: 0, show: true });
  }
  from({ op: "waiting", ...ANNA, msLeft: 1000 });
  from({ op: "knock", ...ANNA, msLeft: 1000 });
  from({ op: "answer", ...ANNA, open: true, msLeft: 1000 });
  from({ op: "answer", ...ANNA, open: false, msLeft: 0 });
  const wire = readFileSync(join(dir, "homesTypes.ts"), "utf8");
  const notices = /export type HomesNotice =([^;]+);/.exec(wire)![1]!.matchAll(/"(\w+)"/g);
  for (const [, key] of notices) from({ op: "notice", key, tone: "ok" });
  expect([...missing]).toEqual([]);
});
