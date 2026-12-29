import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OPEN_AT } from "../rps/showdown.js";
import { gameCallButtons, type GameCall } from "../ui/gameCallCards.js";
import { buildOtherPlayerMenuModel } from "../ui/otherPlayerMenuModel.js";
import { FRAME_THEME, frameState, readFrameMessage } from "./frame.js";
import { BOX_OPENS_MS } from "./index.js";
import { foldsAfter, GamePanel, middleText, statusText } from "./panel.js";
import { localized, type GameState } from "./types.js";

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
    expect(readFrameMessage({ type: "height", height: 200 })).toEqual({ type: "height", height: 200 });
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
