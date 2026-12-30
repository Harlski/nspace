import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_AT } from "../rps/showdown.js";
import { gameCallButtons, type GameCall } from "../ui/gameCallCards.js";
import { buildOtherPlayerMenuModel } from "../ui/otherPlayerMenuModel.js";
import { Faces, FRAME_THEME, frameNews, framePlace, frameState, readFrameMessage } from "./frame.js";
import { GameWorld, ranking, resultTitle } from "./gameWorld.js";
import { BOX_OPENS_MS } from "./index.js";
import { foldsAfter, GamePanel, middleText, statusText } from "./panel.js";
import { clockText } from "./roomTiles.js";
import { isGameWorldRoomId, localized, pointsText, type AddonListEntry, type GameState, type PlaceGuest, type PlaceMode, type PlaceRoom, type PlaceState } from "./types.js";

const repo = (file: string): string => readFileSync(path.join(import.meta.dirname, "../../..", file), "utf8");

const state = (over: Partial<GameState> = {}): GameState => ({
  roomId: "hub",
  gameId: "g1",
  addonId: "tic-tac-toe",
  version: "1.0.0",
  rev: 1,
  phase: "playing",
  me: "p1",
  seats: [
    { ref: "p1", address: "WALLET-A", name: "Ann", here: true },
    { ref: "p2", address: "WALLET-B", name: "Bo", here: true },
  ],
  asked: null,
  msLeft: 1000,
  active: ["p1"],
  scores: null,
  game: {},
  you: null,
  result: null,
  wins: { p1: 0, p2: 0 },
  rematch: [],
  ...over,
});

describe("messages from the frame", () => {
  it("lets moves, heights and ready through", () => {
    expect(readFrameMessage({ type: "ready", x: 1 })).toEqual({ type: "ready" });
    expect(readFrameMessage({ type: "back" })).toEqual({ type: "back" });
    expect(readFrameMessage({ type: "height", height: 200 })).toEqual({ type: "height", height: 200 });
    expect(readFrameMessage({ type: "call", id: 1, fn: "place.mode", args: { mode: "x" } })).toEqual({ type: "call", id: 1, fn: "place.mode", args: { mode: "x" } });
    expect(readFrameMessage({ type: "call", id: 1, fn: "board.place", args: { x: 1 }, gameId: "other", player: "x" })).toEqual({
      type: "call", id: 1, fn: "board.place", args: { x: 1 },
    });
  });

  it("drops everything else, and Space's own functions", () => {
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    for (const bad of [
      null, 1, "ready", [], {}, { type: "state" }, { type: "height", height: "9" }, { type: "height", height: NaN },
      { type: "call", id: 1, fn: "game.leave" }, { type: "call", id: 1, fn: "invite.open", args: { addonId: "x" } },
      { type: "call", id: 1, fn: "place.enter", args: { addonId: "x" } }, { type: "call", id: 1, fn: "place.room", args: { startsAt: 1 } }, { type: "call", id: 1, fn: "banner.enter", args: { banner: "x" } },
      { type: "call", id: 1.5, fn: "board.place" }, { type: "call", id: 1, fn: "__proto__" }, { type: "call", id: 1, fn: ["board.place"] },
      { type: "call", id: 1, fn: "board.place", args: loop }, { type: "call", id: 1, fn: "board.place", args: "x".repeat(600) },
    ]) expect(readFrameMessage(bad)).toBeNull();
  });
});

it("tells the frame no address and no id", () => {
  const text = JSON.stringify(frameState(state()));
  expect(text).toContain("Ann");
  expect(text).not.toMatch(/WALLET|g1|hub/);
});

it("writes points as they are, and meters however far they go", () => {
  const meters = (m: number) => pointsText(Math.round(m * 10), { tenths: true });
  expect([0, 34.2, 999.9].map(meters)).toEqual(["0.0", "34.2", "999.9"]);
  expect([1000, 12_400, 384_400_000, 1.5e14].map(meters)).toEqual(["1 km", "12.4 km", "384K km", "150B km"]);
  const LIGHT_YEAR = 9.4607e15;
  expect([LIGHT_YEAR * 0.99, LIGHT_YEAR * 4.24, LIGHT_YEAR * 2.5e6].map(meters)).toEqual(["9.37T km", "4.24 ly", "2.5M ly"]);
  expect([LIGHT_YEAR * 9.99e14, LIGHT_YEAR * 1.1e15, 1e300].map(meters)).toEqual(["999T ly", "10¹⁵ ly", "10²⁸⁴ ly"]);
  expect([pointsText(1234, {}), pointsText(7, undefined)]).toEqual(["1234", "7"]);
});

it("says how the game stands", () => {
  const over = (result: GameState["result"], more: Partial<GameState> = {}) => statusText(state({ phase: "result", active: [], result, ...more }), 0);
  expect(statusText(state(), 9)).toBe("Your turn");
  expect(statusText(state({ me: "p2" }), 9)).toBe("Ann's turn");
  expect(statusText(state({ phase: "starting" }), 0)).toBe("Starts in 1");
  expect(statusText(state({ seats: state().seats.map((s) => ({ ...s, here: s.ref === "p1" })) }), 9)).toBe("Bo is reconnecting");
  expect(over({ winners: ["p1"], why: "line" })).toBe("You win!");
  expect(over({ winners: ["p2"], why: "line" })).toBe("Bo wins");
  expect(over({ winners: ["p2"], why: "timeout" })).toBe("You ran out of time");
  expect(over({ winners: ["p1"], why: "left" })).toBe("Bo left");
  expect(over({ winners: [], why: "full" })).toBe("Draw");
  expect(over({ winners: ["p1"], why: "line" }, { rematch: ["p2"] })).toBe("Bo wants a rematch");
  expect(over({ winners: ["p1"], why: "line" }, { me: null })).toBe("Ann wins");
});

it("shows the clock between the players, the score when there is one, and the round", () => {
  const none = { p1: 0, p2: 0 };
  expect(middleText(state(), 9)).toEqual({ over: "", big: "9", small: "" });
  expect(middleText(state(), -1).big).toBe("0");
  expect(middleText(state({ phase: "starting", active: [] }), 2)).toEqual({ over: "", big: "", small: "" });
  expect(middleText(state({ phase: "result", active: [], wins: { p1: 1, p2: 0 } }), 0)).toEqual({ over: "", big: "1 – 0", small: "" });
  // In a second game the count is on the pictures.
  expect(middleText(state({ wins: { p1: 1, p2: 0 } }), 9)).toEqual({ over: "", big: "9", small: "" });
  const rounds = (over: Partial<GameState>) => state({ scores: { p1: 2, p2: 1 }, game: { turn: 4, rounds: 5 }, ...over });
  expect(middleText(rounds({ active: ["p1", "p2"] }), 8)).toEqual({ over: "Round 4 of 5", big: "2 – 1", small: "8" });
  // Both choices are shown: no clock, but the round and the score stay.
  expect(middleText(rounds({ active: [], wins: none }), 3)).toEqual({ over: "Round 4 of 5", big: "2 – 1", small: "" });
  expect(middleText(rounds({ phase: "result", active: [] }), 0)).toEqual({ over: "", big: "2 – 1", small: "" });
  // Rounds without points, as in a game with hearts: the clock is in the middle.
  expect(middleText(rounds({ scores: null, active: ["p1", "p2"], wins: { p1: 1, p2: 0 } }), 8)).toEqual({ over: "Round 4 of 5", big: "8", small: "" });
});

it("offers the right buttons on each card", () => {
  const actions = (mode: "open" | "asked" | "watch", isSelf = false) =>
    gameCallButtons({ kind: "community", isSelf, party: [], joined: false, community: { mode, gameId: "g", icon: "🎲", title: "T", note: "", noteAddress: "" } } as unknown as GameCall).map((b) => b.action);
  expect(actions("open")).toEqual(["accept"]);
  expect(actions("asked")).toEqual(["accept", "decline"]);
  expect(actions("open", true)).toEqual(["cancel"]);
  expect(actions("watch")).toEqual(["watch"]);
});

it("offers the games in the menu of another player", () => {
  const input = { username: "Ada", challengeOpen: false, tagCallOpen: false, viewerIsGameAdmin: false, targetIsGameAdmin: false, targetFrozen: false };
  expect(buildOtherPlayerMenuModel(input).panels.play).toBeUndefined();
  const m = buildOtherPlayerMenuModel({ ...input, games: [{ id: "ttt", icon: "⭕", title: "Tic-tac-toe" }] });
  expect(m.panels.root!.rows.at(-1)!.drillTo).toBe("play");
  expect(m.panels.play!.rows).toEqual([{ id: "playGame", label: "⭕ Tic-tac-toe", kind: "action", gameId: "ttt" }]);
});

it("shows the choices when the boxes open", () => expect(BOX_OPENS_MS).toBe(OPEN_AT));

it("picks a language, and falls back to English", () => {
  expect(localized({ en: 1, es: 2 }, "es-MX")).toBe(2);
  expect(localized({ en: 1 }, "vi")).toBe(1);
});

it("has the same colors in the frame's own style sheet", () => {
  const css = repo("addons/sdk/1/space.css");
  for (const [k, v] of Object.entries(FRAME_THEME)) expect(css).toContain(`--${k}: ${v};`);
});

it("closes the frame in on every host", () => {
  const headers = JSON.parse(repo("addons/sdk/frame-headers.json")) as Record<string, string>;
  const csp = headers["Content-Security-Policy"]!;
  expect(csp).toMatch(/^sandbox allow-scripts; default-src 'none';/);
  expect(csp).toContain("connect-src 'none'");
  expect(csp).not.toMatch(/unsafe|allow-same-origin|\*/);
  for (const file of ["vercel.json", "client/vercel.json"]) {
    const { headers: rules } = JSON.parse(repo(file)) as { headers: { source: string; headers: { key: string; value: string }[] }[] };
    const rule = rules.find((r) => r.source === "/addons/(.*)")!;
    expect(Object.fromEntries(rule.headers.map((h) => [h.key, h.value]))).toEqual(headers);
  }
});

describe("the board of a game that is over", () => {
  const over = (more: Partial<GameState> = {}) => state({ phase: "result", active: [], result: { winners: ["p1"], why: "line" }, ...more });
  let panel: GamePanel | null = null;
  const open = (first: GameState, close = () => {}) => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const host = { lang: () => "en", call: () => Promise.resolve(null), close, picture: () => new Promise<string>(() => {}) };
    panel = new GamePanel(document.body, { id: "g", version: "1.0.0", icon: "", frontend: "f/index.html", titles: { en: "G" } } as never, host, first);
    return panel;
  };
  const folded = () => panel!.root.classList.contains("game-panel--folded");
  const buttons = () => [...panel!.root.querySelectorAll<HTMLButtonElement>(".game-panel__actions button")];
  const names = () => buttons().map((b) => b.textContent);
  afterEach(() => {
    panel?.destroy();
    panel = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("stays for a moment when the last move ended the game, and otherwise not", () => {
    expect(foldsAfter(state({ game: { turn: 1 } }), over({ game: { turn: 2 } }))).toBeGreaterThan(1000);
    expect(foldsAfter(state({ game: { turn: 1 } }), over({ game: { turn: 1 } }))).toBe(0);
    expect(foldsAfter(null, over())).toBe(0);
  });

  it("folds away, opens again, and is back for a rematch", () => {
    open(state({ game: { turn: 1 } }));
    expect([folded(), names()]).toEqual([false, []]);
    panel!.update(over({ game: { turn: 2 } }));
    expect([folded(), names()]).toEqual([false, ["Rematch", "Hide game"]]);
    vi.advanceTimersByTime(2000);
    expect([folded(), names()]).toEqual([true, ["Rematch", "Show game"]]);
    buttons()[1]!.click();
    // The other player asks for a rematch: that does not fold it again.
    panel!.update(over({ game: { turn: 2 }, rematch: ["p2"] }));
    vi.advanceTimersByTime(5000);
    expect([folded(), names()]).toEqual([false, ["Rematch", "Hide game"]]);
    buttons()[1]!.click();
    expect(folded()).toBe(true);
    panel!.update(state({ phase: "starting", active: [], game: null }));
    expect([folded(), names()]).toEqual([false, []]);
  });

  it("keeps only a board that somebody opened, and has no rematch then", () => {
    const close = vi.fn();
    open(over(), close);
    vi.advanceTimersByTime(0);
    expect([folded(), panel!.forgotten()]).toEqual([true, false]);
    buttons()[1]!.click();
    expect(panel!.forgotten()).toBe(true);
    expect(names()).toEqual(["Hide game"]);
    buttons()[0]!.click();
    expect(close).toHaveBeenCalledOnce();
  });

  it("can be opened by somebody who watches", () => {
    open(over({ me: null }));
    vi.advanceTimersByTime(0);
    expect(names()).toEqual(["Show game"]);
  });
});

describe("a game in a world of its own", () => {
  const guest = (n: number, name: string, points: number, here = true): PlaceGuest => ({ ref: `p${n}`, address: `WALLET-${n}`, name, here, points });
  const all = (): PlaceGuest[] => [guest(1, "Ann", 4), guest(2, "Bo", 7), guest(3, "Cy", 9, false)];
  /** Three halls: they wait in the first, and somebody else in the second. */
  const rooms = (mine = 0): PlaceRoom[] =>
    [0, 1, 2].map((i) => ({
      startsAt: (i + 1) * 60_000,
      inMs: 25_000 + i * 60_000,
      mine: i === mine,
      people: [...(i === mine ? [{ address: "WALLET-1", name: "Ann" }] : []), ...(i === 1 ? [{ address: "WALLET-9", name: "Di" }] : [])],
    }));
  const place = (over: Partial<PlaceState> = {}): PlaceState => ({
    gameId: "g1",
    addonId: "g",
    version: "1.0.0",
    me: "p1",
    people: all(),
    game: {},
    marks: [],
    earlier: [],
    best: { ever: 0, today: 0 },
    visitors: 3,
    ...over,
  });
  const modes = (mine = 0): PlaceMode[] =>
    ["standard", "infinite"].map((id, i) => ({
      id,
      mine: i === mine,
      people: i ? [{ address: "WALLET-9", name: "Di" }] : [{ address: "WALLET-2", name: "Bo" }],
      best: i ? { address: "WALLET-8", name: "Eve", points: 900, ever: true } : null,
    }));
  let world: GameWorld | null = null;
  const calls: unknown[] = [];
  const close = vi.fn();
  const done = vi.fn();
  const shown = vi.fn();
  const landed = vi.fn();
  /** `inMs`: how long somebody jumps before the hexagon opens. Null: after a reload. */
  const open = (first: PlaceState, inMs: number | null = 0) => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    const call = (fn: string, args?: unknown) => (calls.push([fn, args]), Promise.resolve(null));
    const host = { lang: () => "en", call, close, home: () => ({ x: 300, y: 200 }), shown, landed, done, volume: () => 1, picture: () => new Promise<string>(() => {}) };
    world = new GameWorld(document.body, { id: "g", version: "1.0.0", icon: "🎈", frontend: "f/index.html", most: 4, titles: { en: "Balloons" } } as never, host, first, inMs === null ? null : { from: () => ({ x: 100, y: 100 }), inMs, seen: null });
    return world;
  };
  const root = () => document.querySelector<HTMLElement>(".game-world");
  const card = () => root()!.querySelector<HTMLElement>(".game-world__card")!;
  const tiles = () => [...root()!.querySelectorAll<HTMLButtonElement>(".game-rooms__room")];
  afterEach(() => {
    world?.destroy();
    world = null;
    calls.length = 0;
    for (const f of [close, done, shown, landed]) f.mockClear();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("knows its room, as the server names it", () => {
    expect(repo("server/src/gameWorlds.ts")).toContain('"game-world-"');
    expect([isGameWorldRoomId("game-world-g1"), isGameWorldRoomId("hub")]).toEqual([true, false]);
  });

  it("tells the time, the ranks and who won", () => {
    expect([clockText(61_000), clockText(120_000), clockText(9_100), clockText(-5)]).toEqual(["1:01", "2:00", "0:10", "0:00"]);
    // Whoever left comes last, whatever they had.
    expect(ranking(all()).map((x) => [x.name, x.points, x.place])).toEqual([["Bo", 7, 1], ["Ann", 4, 2], ["Cy", 9, 3]]);
    expect([resultTitle(all(), "p1"), resultTitle(all(), "p2")]).toEqual(["Bo wins", "You win!"]);
    expect(resultTitle([guest(1, "Ann", 5), guest(2, "Bo", 5)], "p1")).toBe("Draw");
    const alone = (points: number, tenths?: true) => resultTitle([guest(1, "Ann", points)], "p1", { tenths } as AddonListEntry);
    expect([alone(1), alone(12), alone(342, true)]).toEqual(["1 point", "12 points", "34.2"]);
  });

  it("tells the game who plays what, without an address", () => {
    const drawn: string[][] = [];
    const faces = new Faces((id, address) => void drawn.push([id, address]));
    const told = framePlace(place({ modes: modes(), choose: true }), faces);
    const id = (address: string) => drawn.find((x) => x[1] === address)![0];
    const both = [
      { id: "standard", mine: true, people: [{ name: "Bo", face: id("WALLET-2") }], best: null },
      { id: "infinite", mine: false, people: [{ name: "Di", face: id("WALLET-9") }], best: { id: id("WALLET-8"), name: "Eve", points: 900, ever: true } },
    ];
    expect([told.choose, told.modes]).toEqual([true, both]);
    expect(framePlace(place({ modes: modes() }), faces).choose).toBe(false);
    const news = frameNews({ gameId: "g1", modes: modes() }, faces);
    expect(news).toEqual({ modes: both });
    expect(JSON.stringify([told, news])).not.toContain("WALLET");
    // A game with one way to play it hears nothing of all this.
    const plain = { ...framePlace(place(), faces), ...frameNews({ gameId: "g1", people: all() }, faces) };
    expect(["modes" in plain, "choose" in plain]).toEqual([false, false]);
  });

  it("hides who plays while they still choose how", () => {
    const people = () => root()!.querySelector<HTMLElement>(".game-world__people")!;
    const w = open(place({ modes: modes(), choose: true }));
    expect([people().hidden, root()!.dataset.part, card().hidden]).toEqual([true, "plays", true]);
    // Others come and go meanwhile.
    w.news({ gameId: "g1", people: all().slice(0, 2), modes: modes() });
    expect(people().hidden).toBe(true);
    w.update(place({ modes: modes() }));
    expect([people().hidden, people().querySelectorAll(".game-world__player").length]).toEqual([false, 3]);
  });

  it("shows the game again after a second try", async () => {
    const w = open(place({ over: true }), null);
    w.roomShown(true);
    vi.advanceTimersByTime(100);
    const parts = w as unknown as { broken(): void; opened: boolean; load(): Promise<void> };
    parts.broken();
    expect([parts.opened, card().hidden]).toEqual([true, false]);
    const load = vi.spyOn(parts, "load").mockResolvedValue();
    card().querySelector("button")!.click();
    expect([load.mock.calls.length, card().hidden]).toEqual([1, true]);
  });

  it("tells the game how much room is left once who plays shows again", () => {
    const w = open(place({ modes: modes(), choose: true }));
    const frame = { el: document.createElement("iframe"), resize: vi.fn(), place: vi.fn(), news: vi.fn(), view: vi.fn(), close: vi.fn() };
    (w as unknown as { frame: typeof frame }).frame = frame;
    w.update(place({ modes: modes() }));
    expect(frame.resize).toHaveBeenCalled();
  });

  const cut = () => root()!.querySelector<HTMLElement>(".game-world__cut")!.style;
  /** What the shape and the world in it are made larger by. Together that must be nothing. */
  const scales = () => [cut(), root()!.querySelector<HTMLElement>(".game-world__view")!.style].map((s) => Number(/scale\(([\d.e-]+)\)/.exec(s.transform)?.[1]));

  it("opens a hexagon over the room, and is open once the room and the game are there", () => {
    open(place(), 600);
    expect([root()!.dataset.curtain, cut().visibility]).toEqual(["closing", "hidden"]);
    expect(world!.msUntilClosed()).toBeGreaterThan(1200);
    vi.advanceTimersByTime(1000);
    const shape = cut().clipPath;
    expect([shape.startsWith('path("M'), cut().visibility, cut().opacity]).toEqual([true, "", "1"]);
    const [before] = scales();
    vi.advanceTimersByTime(100);
    // It grows, and nothing of it is drawn again for that. The world stays as large as it is.
    const [larger, back] = scales();
    expect([cut().clipPath === shape, larger! > before!, Math.abs(larger! * back! - 1) < 1e-6]).toEqual([true, true, true]);
    expect([root()!.dataset.curtain, world!.msUntilClosed() > 0]).toEqual(["closing", true]);
    vi.advanceTimersByTime(300);
    expect([root()!.dataset.curtain, cut().clipPath, cut().transform, world!.msUntilClosed(), world!.hidesRoom()]).toEqual(["shut", "", "", 0, false]);
    world!.roomShown(false);
    world!.roomShown(true);
    // The frame never comes here: the way out is there all the same, with a second try.
    expect(root()!.dataset.curtain).toBe("shut");
  });

  it("shows the halls with who waits in each, and one press goes into another", () => {
    open(place({ rooms: rooms(), people: [guest(1, "Ann", 0)] }));
    const clocks = () => tiles().map((x) => x.querySelector(".game-rooms__clock")!.textContent);
    expect(root()!.dataset.part).toBe("waits");
    expect(clocks()).toEqual(["0:25", "1:25", "2:25"]);
    // Whoever waits, and the places that are free.
    expect(tiles().map((x) => [x.querySelectorAll(".game-world__face").length, x.querySelectorAll(".game-rooms__free").length])).toEqual([[1, 3], [1, 3], [0, 4]]);
    expect(tiles().map((x) => x.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    vi.advanceTimersByTime(16_000);
    expect([clocks()[0], tiles()[0]!.classList.contains("is-soon"), tiles()[1]!.classList.contains("is-soon")]).toEqual(["0:09", true, false]);
    // The one they wait in already does nothing.
    tiles()[0]!.click();
    tiles()[1]!.click();
    expect(calls).toEqual([["place.room", { startsAt: 120_000 }]]);
    world!.news({ gameId: "g1", rooms: rooms(1) });
    expect(tiles().map((x) => x.classList.contains("is-mine"))).toEqual([false, true, false]);
    // It begins: the tiles make room for who plays.
    world!.news({ gameId: "g1", rooms: null });
    expect([root()!.dataset.part, tiles().length, root()!.querySelector<HTMLElement>(".game-world__people")!.hidden]).toEqual(["plays", 0, false]);
  });

  it("shows how it ended after a last look, with the halls that begin next", () => {
    open(place({ best: { ever: 3, today: 3 } }));
    expect([root()!.dataset.part, card().hidden, tiles().length]).toEqual(["plays", true, 0]);
    world!.news({ gameId: "g1", over: true, rooms: rooms(-1), people: all() });
    vi.advanceTimersByTime(2100);
    expect(card().hidden).toBe(true);
    vi.advanceTimersByTime(200);
    expect([card().hidden, card().querySelector("h2")!.textContent, tiles().length]).toEqual([false, "Bo wins", 3]);
    expect([...card().querySelectorAll("li")].map((li) => li.querySelector(".game-world__name")!.textContent)).toEqual(["Bo", "Ann", "Cy"]);
    expect(card().querySelector(".game-world__best")!.classList.contains("is-new")).toBe(true);
    tiles()[2]!.click();
    expect(calls).toEqual([["place.room", { startsAt: 180_000 }]]);
    // They are in it: the card is gone.
    world!.update(place({ rooms: rooms(2), people: [guest(1, "Ann", 0)] }));
    expect([card().hidden, root()!.dataset.part, tiles().length]).toEqual([true, "waits", 3]);
  });

  it("does not lie an empty card over a game that already runs", () => {
    open(place(), null);
    vi.advanceTimersByTime(0);
    expect([root()!.dataset.curtain, card().hidden]).toEqual(["shut", true]);
  });

  it("asks before it goes, draws back at once, and is gone when the hexagon is where they came from", () => {
    open(place());
    vi.advanceTimersByTime(1000);
    root()!.querySelector<HTMLButtonElement>(".game-world__exit")!.click();
    expect(close).toHaveBeenCalledOnce();
    // The room takes a while: they see that something happens.
    world!.drawBack();
    expect([root()!.dataset.curtain, scales()]).toEqual(["out", [1, 1]]);
    vi.advanceTimersByTime(60);
    const [grown] = scales();
    vi.advanceTimersByTime(300);
    expect([grown! > scales()[0]!, scales()[0]! > 0.9]).toEqual([true, true]);
    world!.leave(true);
    expect(world!.belongsTo("g1")).toBe(false);
    vi.advanceTimersByTime(3000);
    expect([root()!.dataset.curtain, shown.mock.calls.length, done.mock.calls.length]).toEqual(["out", 0, 0]);
    world!.roomShown(true);
    expect(shown).not.toHaveBeenCalled();
    world!.roomShown(false);
    expect([root()!.dataset.curtain, shown.mock.calls.length, landed.mock.calls.length]).toEqual(["away", 1, 0]);
    vi.advanceTimersByTime(470);
    expect([landed.mock.calls.length, done.mock.calls.length]).toEqual([1, 0]);
    vi.advanceTimersByTime(200);
    expect(done).toHaveBeenCalledOnce();
  });

  it("goes without a trace when it ends before anything covers the room", () => {
    open(place(), 600);
    vi.advanceTimersByTime(200);
    world!.leave(false);
    expect([done.mock.calls.length, shown.mock.calls.length]).toEqual([1, 0]);
    vi.advanceTimersByTime(3000);
    expect(root()!.dataset.curtain).toBe("closing");
  });

  it("comes back to the room by itself when nothing answers", () => {
    open(place());
    vi.advanceTimersByTime(1000);
    world!.leave(true);
    vi.advanceTimersByTime(13_000);
    expect([shown.mock.calls.length, done.mock.calls.length]).toEqual([1, 1]);
  });
});

it("goes by the clock of the hall they are in, also after they went to a younger one", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("ResizeObserver", class { observe(): void {} });
  const file = path.join(import.meta.dirname, "../../../addons/sdk/1/space.js");
  const { space } = (await import(/* @vite-ignore */ file)) as { space: { start(h: object): void; readonly time: number } };
  space.start({});
  const port: { onmessage?: (m: { data: unknown }) => void; postMessage: () => void } = { postMessage: () => {} };
  window.dispatchEvent(Object.assign(new Event("message"), { source: window, data: { type: "space" }, ports: [port] }));
  const comes = (type: string, now: number) => port.onmessage!({ data: { type, [type]: { game: { now } } } });
  comes("state", 90_000);
  comes("news", 90_000);
  expect(Math.abs(space.time - 90_000)).toBeLessThan(200);
  comes("state", 40);
  expect(Math.abs(space.time - 40)).toBeLessThan(200);
  vi.unstubAllGlobals();
});
