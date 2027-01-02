import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ServerMessage } from "../net/ws.js";
import type { WorldHost } from "./shared.js";

vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));
vi.mock("@nspace/i18n", () => ({
  t: (key: string, values?: Record<string, unknown>) => (values?.name ? `${key}|${String(values.name)}` : key),
  getSharedTranslator: () => ({ subscribe: () => () => {} }),
}));
const { createFriends } = await import("./friends.js");

const ME = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const ANNA = { address: "NQ07 0000 0000 0000 0000 0000 0000 0000 0002", name: "Anna" };
const BEN = { address: "NQ07 0000 0000 0000 0000 0000 0000 0000 0003", name: "Ben" };
type State = Extract<ServerMessage, { type: "friendsState" }>;
const empty: State = {
  type: "friendsState",
  friends: [],
  incoming: [],
  outgoing: [],
  settings: { availability: "open", requests: true, arrivals: "favourites" },
  party: null,
  invites: [],
};
const friend = { ...ANNA, favourite: false, status: "online" as const, place: "Hub", here: false, canGo: true };
const party = {
  leader: ANNA.address,
  members: [
    { ...ANNA, leader: true, online: true, here: false },
    { address: ME, name: "Me", leader: false, online: true, here: true },
  ],
  invited: [],
  place: "Hub",
  destination: "trip",
  canTravel: true,
};

let host: { [K in keyof WorldHost]: WorldHost[K] } & { send: ReturnType<typeof vi.fn>; follow: ReturnType<typeof vi.fn>; toast: ReturnType<typeof vi.fn> };
let friends: ReturnType<typeof createFriends>;
const $ = (key: string): HTMLButtonElement | null => document.querySelector(`[data-k="${key}"]`);
const cards = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(".cwf-prompt")];
const sentTypes = (): string[] => host.send.mock.calls.map(([m]) => (m as { type: string }).type);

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
  friends = createFriends(host);
});
afterEach(() => {
  friends.dispose();
  vi.useRealTimers();
});

it("opens, keeps itself fresh, and stops when it closes", () => {
  friends.open();
  friends.open();
  expect(host.opened).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(5000);
  expect(sentTypes()).toEqual(["friendsList", "friendsList", "friendsList"]);
  friends.close();
  friends.close();
  expect(host.closed).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(20_000);
  expect(host.send).toHaveBeenCalledTimes(3);
});

it("goes to a friend, and asks before removing one", () => {
  friends.open();
  friends.receive({ ...empty, friends: [friend] });
  $(`more:${ANNA.address}`)!.click();
  $(`remove:${ANNA.address}`)!.click();
  expect(sentTypes()).not.toContain("friendsRemove");
  expect(document.activeElement).toBe($(`keep:${ANNA.address}`));
  $(`sure:${ANNA.address}`)!.click();
  expect(host.send).toHaveBeenCalledWith({ type: "friendsRemove", address: ANNA.address });
  $(`go:${ANNA.address}`)!.click();
  expect(host.follow).toHaveBeenCalledWith(ANNA.address);
  expect(host.closed).toHaveBeenCalledTimes(1);
});

it("leads into the game of a friend, and says whether they wait for others there", () => {
  friends.open();
  friends.receive({ ...empty, friends: [{ ...friend, game: "crossfire", waits: true }] });
  const row = (): string => document.querySelector(".cwf__row")!.textContent!;
  expect([row().includes('friends.waiting'), $(`play:${ANNA.address}`)!.textContent, $(`go:${ANNA.address}`)]).toEqual([true, "friends.joinGame", null]);
  friends.receive({ ...empty, friends: [{ ...friend, game: "crossfire" }] });
  expect([row().includes('friends.playing'), $(`play:${ANNA.address}`)!.textContent], "they are asked then").toEqual([true, "friends.playWith"]);
  $(`play:${ANNA.address}`)!.click();
  expect(host.send).toHaveBeenLastCalledWith({ type: "hall", op: "to", address: ANNA.address });
  expect(host.closed).toHaveBeenCalledTimes(1);
});

it("makes a game with a friend who is somewhere else, in two presses", () => {
  host.games = () => ["crossfire", "vault"];
  friends.open();
  friends.receive({ ...empty, friends: [friend] });
  $(`more:${ANNA.address}`)!.click();
  $(`games:${ANNA.address}`)!.click();
  expect([...document.querySelectorAll(".cwf__games button")].map((b) => b.textContent)).toEqual(["hall.game.crossfire", "hall.game.vault"]);
  $("game:vault")!.click();
  expect(host.send).toHaveBeenLastCalledWith({ type: "hall", op: "to", address: ANNA.address, game: "vault" });
  expect(host.closed).toHaveBeenCalledTimes(1);
  // Nothing to choose from, or somebody who is not there.
  host.games = () => [];
  friends.open();
  $(`more:${ANNA.address}`)!.click();
  expect($(`games:${ANNA.address}`)).toBeNull();
});

it("keeps the focus and the typed address when news arrives", () => {
  friends.open();
  friends.receive({ ...empty, friends: [friend] });
  $(`star:${ANNA.address}`)!.focus();
  friends.receive({ ...empty, friends: [{ ...friend, favourite: true }] });
  expect(document.activeElement).toBe($(`star:${ANNA.address}`));
  expect($(`star:${ANNA.address}`)!.getAttribute("aria-pressed")).toBe("true");
  document.getElementById("cwf-tab-find")!.click();
  const input = document.querySelector<HTMLInputElement>("#cwf-address")!;
  input.focus();
  input.value = "NQ07";
  friends.receive({ type: "friendsPeople", people: [{ ...BEN, place: null, here: true }] });
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("NQ07");
  $(`add:${BEN.address}`)!.click();
  expect(host.send).toHaveBeenLastCalledWith({ type: "friendsAdd", address: BEN.address });
});

it("shows the player it was opened for, with what can be done", () => {
  friends.openPlayer(ANNA.address.replace(/ /g, ""));
  friends.receive(empty);
  expect(document.querySelector(".cwf__focused button")!.textContent).toBe("friends.add");
  friends.receive({ ...empty, incoming: [ANNA] });
  expect($(`yes:${ANNA.address}`)).not.toBeNull();
  friends.receive({ ...empty, friends: [friend] });
  expect($(`invite:${ANNA.address}`)).not.toBeNull();
});

it("a party call only moves the player who says yes, to the room they were shown", () => {
  friends.receive({ ...empty, party });
  friends.receive({ type: "friendsMeet", leader: ANNA, place: "Hub", destination: "trip", expiresInMs: 60_000 });
  expect(cards()).toHaveLength(1);
  expect(host.send).not.toHaveBeenCalled();
  const [go, stay] = cards()[0]!.querySelectorAll("button");
  stay!.click();
  expect(cards()).toHaveLength(0);
  expect(host.send).not.toHaveBeenCalled();
  friends.receive({ type: "friendsMeet", leader: ANNA, place: "Hub", destination: "trip", expiresInMs: 60_000 });
  go!.click(); // an old button does the same thing it always said
  expect(host.send).toHaveBeenLastCalledWith({ type: "friendsTravel", place: "Hub", destination: "trip" });
  friends.receive({ type: "friendsMeet", leader: ANNA, place: "Hub", destination: "trip", expiresInMs: 60_000 });
  friends.receive({ ...empty, party: { ...party, place: "Park" } });
  expect(cards()).toHaveLength(0);
});

it("asks about an invite once, and drops the card when the invite is gone", () => {
  const invites = [{ id: "a", from: ANNA, size: 1, expiresInMs: 1000 }];
  friends.receive({ ...empty, invites });
  friends.receive({ ...empty, invites });
  expect(cards()).toHaveLength(1);
  cards()[0]!.querySelector("button")!.click();
  expect(host.send).toHaveBeenLastCalledWith({ type: "friendsInviteAccept", id: "a" });
  friends.receive({ ...empty, invites: [{ ...invites[0]!, id: "b" }] });
  vi.advanceTimersByTime(1000);
  expect(cards()).toHaveLength(0);
  friends.receive({ ...empty, invites: [{ ...invites[0]!, id: "c" }] });
  friends.receive(empty);
  expect(cards()).toHaveLength(0);
});

it("saves settings", () => {
  friends.open();
  friends.receive(empty);
  document.getElementById("cwf-tab-settings")!.click();
  document.querySelector<HTMLInputElement>('[data-k="availability:busy"]')!.click();
  expect(host.send).toHaveBeenLastCalledWith({ type: "friendsSettings", availability: "busy" });
  expect(document.querySelector<HTMLInputElement>('[data-k="availability:busy"]')!.checked).toBe(true);
});

it("has a text for every key, and no text without a use", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  const read = (path: string): string => readFileSync(join(here, path), "utf8");
  const texts = Object.keys(JSON.parse(read("../../../packages/i18n/src/locales/en.json")) as object).filter(k => k.startsWith("friends."));
  const client = read("./friends.ts");
  const server = read("../../../server/src/connected/friends.ts");
  const used = new Set([...client.matchAll(/"(friends\.[A-Za-z.]+)"/g)].map((m) => m[1]!));
  for (const [, key] of server.matchAll(/(?:notice\(\w+, |no\()"(\w+)"/g)) used.add(`friends.notice.${key}`);
  for (const v of ["friends", "find", "settings"]) used.add(`friends.tab.${v}`);
  for (const v of ["online", "busy", "offline"]) used.add(`friends.status.${v}`);
  for (const v of ["open", "friends", "busy", "hidden"]) used.add(`friends.settings.${v}`).add(`friends.settings.${v}.hint`);
  for (const v of ["off", "favourites", "all"]) used.add(`friends.settings.arrivals.${v}`);
  expect([...used].filter((k) => !texts.includes(k))).toEqual([]);
  expect(texts.filter((k) => !used.has(k))).toEqual([]);
});
