import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import * as server from "../../../server/src/hall/colorCall.js";
import { HALL_GAMES } from "../../../server/src/hall/catalog.js";
import { EXPERIENCE_HALL_ROOM_ID as SERVER_HALL, hallRunRoomId } from "../../../server/src/hall/rooms.js";
import type { HallMessage as ServerHallMessage } from "../../../server/src/hall/wire.js";
import en from "../../../packages/i18n/src/locales/en.json";
import type { Game } from "../game/Game.js";
import type { ServerMessage } from "../net/ws.js";
import { closeWindows } from "../ui/oneWindow.js";
import { createHall } from "./hall.js";
import { SIDE, cracked, halfOf } from "./hallColorCall.js";
import { COLORS } from "./hallColorCallDraw.js";
import { EXPERIENCE_HALL_ROOM_ID, GAME_COLORS, HALL_MODES, isHallRunRoom, type HallCard, type HallMessage, type HallResultRow, type HallRun } from "./hallTypes.js";

vi.mock("@nspace/i18n", () => ({
  t: (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k),
  getSharedTranslator: () => ({ subscribe: () => () => {} }),
}));

const cells = (c = "n"): string => c.repeat(SIDE * SIDE);
const card = (more: Partial<HallCard> = {}): HallCard => ({
  id: "color-call", waiting: 0, startsInMs: null, playing: 0, min: 2, max: 8, best: null, today: null, wins: null, dailyDone: false, leader: null, ...more,
});
const run = (more: Partial<HallRun> = {}, view: Partial<HallRun["view"]> = {}): HallRun => ({
  id: 1, game: "color-call", mode: "together", phase: "go", leftMs: 0,
  players: [{ address: "ADA", name: "Ada", me: true, out: false, points: 0, gained: 0 }, { address: "BOB", name: "Bob", me: false, out: false, points: 0, gained: 0 }],
  view: { round: 1, kind: "call", step: "move", leftMs: 3000, totalMs: 3000, call: 1, cells: cells("1"), fell: [], again: false, ...view },
  ...more,
});

const row = (address: string, more: Partial<HallResultRow> = {}): HallResultRow => ({ address, name: address, place: 1, points: 0, left: false, me: address === "ADA", steps: 0, tile: null, ...more });

function setup() {
  document.body.innerHTML = "";
  let room = "chamber";
  let tile = { x: 5, z: 5 };
  const scene = new THREE.Scene();
  const requestAmbientFrame = vi.fn();
  const bodies = new Map(["ADA", "BOB"].map((a) => {
    const body = new THREE.Sprite();
    const group = new THREE.Group().add(body);
    group.userData["nameSprite"] = new THREE.Sprite();
    return [a, body];
  }));
  const game = {
    getRoomId: () => room, getSelfPosition: () => ({ ...tile, y: 0 }), isRoomHeld: () => false, isRoomChangePending: () => false,
    requestRenderFor: vi.fn(), overlayView: () => ({ scene, bufferHeight: 900, camera: { top: 9, bottom: -9, zoom: 1 }, requestAmbientFrame }), setWalkHeld: vi.fn(), setStageView: vi.fn(),
    getAvatarIdenticonSprite: (a: string) => bodies.get(a) ?? null, avatarIdenticonDiameter: () => 1, getWorldScreenPosition: () => null,
  };
  const sent: Array<Record<string, unknown>> = [];
  const host = {
    parent: document.body, game: game as unknown as Game, self: () => "ADA", token: () => "",
    send: (m: object) => (sent.push(m as Record<string, unknown>), true),
    toast: vi.fn(), join: vi.fn(), follow: vi.fn(), opened: vi.fn(), closed: vi.fn(), playerMade: vi.fn(), cue: vi.fn(), countIn: vi.fn(),
    outOf: vi.fn(), covered: vi.fn(() => false),
  };
  const ui = createHall(host);
  const get = (m: object): void => ui.receive({ type: "hall", ...m } as ServerMessage);
  const games = (more: Partial<HallCard> = {}): void => get({ kind: "games", games: [card(more)], dayEndsInMs: 3_600_000, doorways: [{ game: "color-call", at: { x: 0, z: 0 } }] });
  return {
    ui, game, host, sent, get, games, bodies, scene, requestAmbientFrame,
    ops: () => sent.map((m) => m["op"]),
    text: (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => !e.closest("[hidden]")).map((e) => e.textContent).join("|"),
    press(id: string): void {
      const b = [...document.querySelectorAll<HTMLElement>(`[data-id="${id}"]`)].find((e) => !e.closest("[hidden]"));
      if (!b) throw new Error(`no button ${id}`);
      b.click();
    },
    has: (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-id="${id}"]`)].some((e) => !e.closest("[hidden]")),
    /** On the way to a room: the welcome, and then its picture. */
    goTo(id: string): void {
      ui.receive({ type: "welcome", roomId: id } as ServerMessage);
      room = id;
    },
    stand: (x: number, z: number) => void (tile = { x, z }),
  };
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  closeWindows();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("what both sides have to agree on", () => {
  it("is the same", () => {
    expect([SIDE, [...COLORS]]).toEqual([server.SIDE, [...server.COLORS]]);
    expect(EXPERIENCE_HALL_ROOM_ID).toBe(SERVER_HALL);
    expect(isHallRunRoom(hallRunRoomId("a1"))).toBe(true);
    for (const g of HALL_GAMES) expect(Number.parseInt(GAME_COLORS[g.id].slice(1), 16)).toBe(g.rgb);
    // Checked by the compiler: a message of the server is one that the client understands, and back.
    const there = (m: ServerHallMessage): HallMessage => m;
    const back = (m: HallMessage): ServerHallMessage => m;
    expect(there).not.toBe(back);
  });

  it("has a text for everything the server can say", () => {
    const wire = readFileSync(join(__dirname, "../../../server/src/hall/wire.ts"), "utf8");
    const notes = /HallNote =([^;]+);/.exec(wire)![1]!.match(/\w+/g)!;
    const texts = [
      ...notes.map((n) => `hall.note.${n}`),
      ...HALL_MODES.flatMap((m) => [`hall.mode.${m}`, `hall.board.${m}`]),
      ...HALL_GAMES.flatMap((g) => [`hall.game.${g.id}`, `hall.about.${g.id}`]),
      ...COLORS.map((_, i) => `hall.cc.color.${i}`),
      ...["call", "memory", "cracks", "luck"].map((k) => `hall.cc.next.${k}`),
    ];
    expect(texts.filter((k) => !(k in en))).toEqual([]);
  });

  it("sees in the floor what the round shows", () => {
    for (let n = 1; n < 30; n++) {
      const r = server.makeRound("seed", n, true);
      const at = (ms: number): string => server.cellsAt(r, "move", ms);
      expect(halfOf(at(0))).toBe(r.half);
      expect([cracked(at(0)), cracked(at(r.cracksAt + 1))], `round ${n}`).toEqual([false, r.kind === "cracks"]);
    }
  });
});

describe("choosing a game", () => {
  it("lists the games and leads on to what players build", () => {
    const { ui, games, press, host, text, ops } = setup();
    ui.open();
    games({ waiting: 1 });
    expect(ops()).toEqual(["look"]);
    expect(text(".cwx-card strong")).toBe("hall.game.color-call|hall.made");
    press("made");
    expect(host.playerMade).toHaveBeenCalled();
    expect(ops()).toEqual(["look", "away"]);
  });

  it("starts alone, the challenge of the day, or a line", () => {
    const { ui, games, press, sent, has } = setup();
    ui.open();
    games();
    press("game-color-call");
    press("play");
    expect(sent.at(-1)).toMatchObject({ op: "play", game: "color-call", mode: "alone" });
    press("mode-daily");
    games({ dailyDone: true });
    expect(document.querySelector<HTMLButtonElement>('[data-id="play"]')!.disabled).toBe(true);
    press("mode-together");
    press("play");
    expect(sent.filter((m) => m["op"] === "play").at(-1)).toMatchObject({ mode: "together" });
    expect(has("play"), "the window made room").toBe(false);
  });

  it("shows how a game goes instead of telling it, also to those who wait", () => {
    const { ui, games, press, get } = setup();
    const label = (): Array<string | null> => [...document.querySelectorAll(".cwx-demo:not([aria-hidden])")].map((e) => e.getAttribute("aria-label"));
    ui.open();
    games();
    press("game-color-call");
    expect(label(), "read out to whoever does not see it").toEqual(["hall.about.color-call"]);
    const picture = document.querySelector(".cwx-win button.cwx-demo");
    games({ playing: 3 });
    expect(document.querySelector(".cwx-win button.cwx-demo"), "goes on where it was").toBe(picture);
    ui.close();
    get({ kind: "line", line: { game: "color-call", names: ["Ada"], min: 2, max: 8, startsInMs: null, joined: true } });
    expect(document.querySelector(".cwc-chip .cwx-demo")).not.toBeNull();
  });

  it("goes straight to the others when somebody waits", () => {
    const { ui, games, press, text } = setup();
    ui.open();
    games({ waiting: 1, startsInMs: null });
    press("game-color-call");
    expect(text('[aria-selected="true"]')).toBe("hall.mode.together");
  });

  it("opens at the doorway of a game, once for each time somebody walks into it", () => {
    const { ui, games, goTo, stand, has, host } = setup();
    goTo(EXPERIENCE_HALL_ROOM_ID);
    games();
    stand(0, 1);
    ui.frame(0);
    expect(has("play")).toBe(false);
    stand(0, 0);
    ui.frame(0);
    expect(has("play")).toBe(true);
    ui.close();
    ui.frame(0);
    expect(host.opened).toHaveBeenCalledTimes(1);
  });

  it("has light that moves, but not for people who ask for less motion, and none of it in other rooms", () => {
    const { ui, games, goTo, scene, requestAmbientFrame } = setup();
    const less = vi.fn(() => ({ matches: true }));
    vi.stubGlobal("matchMedia", less);
    goTo(EXPERIENCE_HALL_ROOM_ID);
    games();
    ui.frame(0);
    expect([scene.children.length, requestAmbientFrame.mock.calls.length]).toEqual([1, 0]);
    less.mockReturnValue({ matches: false });
    ui.frame(0);
    expect(requestAmbientFrame).toHaveBeenCalledTimes(1);
    goTo("chamber");
    ui.frame(0);
    expect([scene.children.length, requestAmbientFrame.mock.calls.length]).toEqual([0, 1]);
  });
});

describe("the line", () => {
  const line = { game: "color-call", names: ["Bob"], min: 2, max: 8, startsInMs: null, joined: false } as const;

  it("asks others in the room, who can say no", () => {
    const { get, press, has, sent } = setup();
    get({ kind: "line", line });
    press("join");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "together" });
    press("hide");
    get({ kind: "line", line: { ...line, names: ["Bob", "Cy"], startsInMs: 9000 } });
    expect(has("join"), "not again for the same line").toBe(false);
    get({ kind: "line", line: null });
    get({ kind: "line", line });
    expect(has("join")).toBe(true);
  });

  it("is gone in another room until the server says it again", () => {
    const { get, goTo, has } = setup();
    get({ kind: "line", line: { ...line, joined: true } });
    expect(has("leaveLine")).toBe(true);
    goTo("r1");
    expect(has("leaveLine")).toBe(false);
  });
});

describe("a run", () => {
  it("tells the server once that the room is on screen", () => {
    const { ui, get, goTo, ops, game } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run({ phase: "gather" }) });
    ui.frame(0);
    ui.frame(0);
    expect(ops()).toEqual(["ready"]);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(true);
  });

  it("shows the colors, asks for one, and nobody walks while the floor falls", () => {
    const { ui, get, goTo, text, game, host, bodies } = setup();
    goTo("xp-1");
    const ask = (): HTMLElement => document.querySelector<HTMLElement>(".cwx-ask")!;
    get({ kind: "run", run: run({}, { step: "look", call: -1 }) });
    ui.frame(0);
    expect([text(".cwx-task"), ask().hidden]).toEqual(["hall.cc.memory.look", true]);
    get({ kind: "run", run: run({}, { cells: cells() }) });
    ui.frame(0);
    expect([text(".cwx-task"), ask().hidden]).toEqual(["hall.cc.color.1", false]);
    expect(ask().textContent).toContain("hall.cc.color.1");
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(false);
    expect(host.cue.mock.calls.map(([c]) => c)).toEqual(["call"]);
    host.cue.mockClear();
    get({ kind: "run", run: run({}, { step: "show" }) });
    expect(ask().hidden).toBe(true);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(true);
    get({ kind: "run", run: run({ players: [{ address: "ADA", name: "Ada", me: true, out: false, points: 120, gained: 120 }, { address: "BOB", name: "Bob", me: false, out: true, points: 0, gained: 0 }] }, { step: "drop", cells: cells("."), fell: ["BOB"] }) });
    expect(text(".cwx-task")).toBe("+120");
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(true);
    expect(host.cue.mock.calls.map(([c]) => c)).toEqual(["fall", "held"]);
    vi.spyOn(performance, "now").mockReturnValue(performance.now() + 700);
    ui.frame(0);
    expect(bodies.get("BOB")!.position.y).toBeLessThan(-1);
    expect(bodies.get("ADA")!.position.y).toBe(0);
    get({ kind: "run", run: run({}, { step: "back", cells: cells() }) });
    expect(bodies.get("BOB")!.position.y, "stands again").toBe(0.5);
  });

  it("shows the results, and goes again or back", async () => {
    const { ui, get, goTo, press, sent, text, game } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run() });
    ui.frame(0);
    const results = { dropped: false, record: false, trail: [1, 2], standing: { points: 3, place: 1, of: 9 }, rows: [row("ADA", { place: 1, points: 900, steps: 2 }), row("BOB", { place: 2, points: 700, left: true })] };
    get({ kind: "run", run: run({ phase: "over", results }) });
    expect([text(".cwx-hud"), text(".cwx-over__head strong")]).toEqual(["", "hall.over.won"]);
    // The picture has the names and the points. In words they are there as well.
    for (const part of ["hall.over.won. ", "1. ADA", "2. BOB", '"points":900']) expect(text(".cwx-over__said")).toContain(part);
    press("again");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "together" });
    press("leave");
    expect(sent.at(-1)).toMatchObject({ op: "leave" });
    get({ kind: "run", run: null });
    goTo("chamber");
    ui.frame(0);
    await vi.waitFor(() => expect(document.querySelector<HTMLElement>(".cwx-over")!.hidden).toBe(true));
    expect(text(".cwx-hud")).toBe("");
    expect(game.setStageView).toHaveBeenLastCalledWith(null);
  });

  it("alone, falls right on into the results, and up again into the next run", async () => {
    const { ui, get, goTo, press, text } = setup();
    goTo("xp-1");
    const alone = (more: Partial<HallRun>, view: Partial<HallRun["view"]> = {}): void => get({ kind: "run", run: run({ mode: "alone", players: [{ address: "ADA", name: "Ada", me: true, out: false, points: 120, gained: 0 }], ...more }, view) });
    const over = document.querySelector<HTMLElement>(".cwx-over")!;
    alone({}, { step: "show" });
    ui.frame(0);
    alone({}, { step: "drop", cells: cells("."), fell: ["ADA"] });
    ui.frame(0);
    expect(over.hidden).toBe(true);
    const start = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(start + 900);
    ui.frame(0);
    expect([over.hidden, text(".cwx-hud"), text(".cwx-buttons")], "the server has not said yet how it went").toEqual([false, "", ""]);
    const results = { dropped: false, record: false, trail: [1], standing: { points: 500, place: 4, of: 9 }, rows: [row("ADA", { place: 1, points: 120, steps: 1, tile: 7 })] };
    alone({ phase: "over", results });
    expect(over.dataset["how"]).toBe("landing");
    expect(text(".cwx-over .cwx-facts")).toContain('hall.yourBest {"points":"500"}');
    press("again");
    alone({ id: 2, phase: "ready" });
    expect(over.classList.contains("is-gone")).toBe(true);
    expect(text(".cwx-task"), "the bar is back at once").not.toBe("");
  });

  it("behind a banner: asks on the floor how they want to play, once they have landed on it", () => {
    const { ui, get, games, goTo, press, sent, text, has, host, game } = setup();
    const DOOR = "banner-1";
    const choose = document.querySelector<HTMLElement>(".cwx-choose")!;
    const way = (mode: string): HTMLButtonElement => document.querySelector(`[data-id="way-${mode}"]`)!;
    games();
    goTo("xp-1");
    host.covered.mockReturnValue(true);
    get({ kind: "run", run: run({ phase: "choose", mode: "alone", door: DOOR }) });
    ui.frame(0);
    expect([choose.hidden, text(".cwx-hud")], "not while the way in covers it").toEqual([true, ""]);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(true);
    host.covered.mockReturnValue(false);
    ui.frame(0);
    expect([choose.hidden, text(".cwx-way strong")]).toEqual([false, "hall.mode.alone|hall.mode.daily|hall.mode.together"]);

    const card = way("together");
    get({ kind: "live", games: [{ id: "color-call", waiting: 1, playing: 0, startsInMs: null }] });
    expect(card.textContent, "somebody waits in another room").toContain('hall.line.count {"n":1,"max":8}');
    press("way-together");
    expect(sent.at(-1)).toMatchObject({ op: "play", game: "color-call", mode: "together" });
    get({ kind: "line", line: { game: "color-call", names: ["Ada"], min: 2, max: 8, startsInMs: null, joined: true } });
    games({ waiting: 1, dailyDone: true, today: { points: 40, place: 2, of: 5 } });
    expect(way("together"), "a press on it does not get lost").toBe(card);
    expect(card.textContent).toContain("hall.line.leave");
    expect(has("leaveLine"), "the card says it, not a note").toBe(false);
    press("way-together");
    expect(sent.at(-1)).toMatchObject({ op: "leaveLine" });
    expect([way("daily").disabled, way("daily").textContent]).toEqual([true, expect.stringContaining('hall.yourToday {"points":"40"}')]);
    press("way-alone");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "alone" });

    get({ kind: "run", run: run({ phase: "ready", mode: "alone", door: DOOR }) });
    expect([choose.hidden, has("way-alone")]).toEqual([true, false]);
    get({ kind: "run", run: run({ phase: "over", mode: "alone", door: DOOR, results: { dropped: false, record: false, trail: [], standing: null, rows: [row("ADA")] } }) });
    press("choose");
    expect(sent.at(-1)).toMatchObject({ op: "choose" });
    get({ kind: "run", run: run({ id: 2, phase: "choose", mode: "alone", door: DOOR }) });
    expect(choose.hidden).toBe(false);
    press("leave");
    expect(sent.at(-1)).toMatchObject({ op: "leave" });
    expect(host.outOf).toHaveBeenCalledWith(DOOR, null);
  });

  it("goes back out of the banner when the server sends them home, and not anywhere else", () => {
    const { ui, get, games, goTo, host, has } = setup();
    games();
    goTo("xp-1");
    get({ kind: "run", run: run({ phase: "choose", mode: "alone", door: "banner-1" }) });
    ui.frame(0);
    get({ kind: "run", run: null });
    expect(host.outOf).toHaveBeenCalledOnce();
    get({ kind: "run", run: run({ phase: "over", mode: "alone", results: { dropped: false, record: false, trail: [], standing: null, rows: [row("ADA")] } }) });
    expect(has("choose"), "they came in from somewhere else").toBe(false);
    get({ kind: "run", run: null });
    expect(host.outOf).toHaveBeenCalledOnce();
  });

  it("leaves nothing behind when the switch goes off in the middle of it", () => {
    const { ui, get, goTo, text, game } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run({}, { step: "drop", cells: cells(".") }) });
    ui.frame(0);
    ui.reset();
    expect(text(".cwx-hud")).toBe("");
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(false);
    expect(game.setStageView).toHaveBeenLastCalledWith(null);
  });
});
