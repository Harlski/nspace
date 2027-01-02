import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import * as server from "../../../server/src/hall/colorCall.js";
import { HALL_GAMES } from "../../../server/src/hall/catalog.js";
import { EXPERIENCE_HALL_ROOM_ID as SERVER_HALL, hallRunRoomId, lobbyFloor, standOf } from "../../../server/src/hall/rooms.js";
import { HALL_CHEERS as SERVER_CHEERS, type HallMessage as ServerHallMessage } from "../../../server/src/hall/wire.js";
import en from "../../../packages/i18n/src/locales/en.json";
import type { Game } from "../game/Game.js";
import type { ServerMessage } from "../net/ws.js";
import { closeWindows } from "../ui/oneWindow.js";
import { LOBBY_AREA, createHall } from "./hall.js";
import { GAMES } from "./hallGames.js";
import { SIDE, STAND, cracked, halfOf } from "./hallColorCall.js";
import { endingOf } from "./hallOver.js";
import { howTo } from "./hallInfo.js";
import { worthText } from "./hallWorth.js";
import { COLORS } from "./hallColorCallDraw.js";
import { EXPERIENCE_HALL_ROOM_ID, GAME_COLORS, HALL_CHEERS, HALL_MODES, isHallRunRoom, type HallCard, type HallInvite, type HallLobby, type HallMessage, type HallResultRow, type HallRun } from "./hallTypes.js";

vi.mock("@nspace/i18n", () => ({
  t: (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k),
  getSharedTranslator: () => ({ subscribe: () => () => {} }),
}));

const cells = (c = "n"): string => c.repeat(SIDE * SIDE);
const card = (more: Partial<HallCard> = {}): HallCard => ({
  id: "color-call", waiting: 0, playing: 0, min: 2, max: 8, best: null, today: null, wins: null, dailyDone: false, leader: null, ...more,
});
const run = (more: Partial<HallRun> = {}, view: Partial<HallRun["view"]> = {}): HallRun => ({
  id: 1, game: "color-call", mode: "together", phase: "go", leftMs: 0,
  players: [{ address: "ADA", name: "Ada", me: true, out: false, points: 0, gained: 0 }, { address: "BOB", name: "Bob", me: false, out: false, points: 0, gained: 0 }],
  view: { round: 1, kind: "call", step: "move", leftMs: 3000, totalMs: 3000, call: 1, cells: cells("1"), fell: [], again: false, ...view },
  ...more,
});
/** The floor of a lobby while nobody plays on it. */
const bare = (more: Partial<HallRun> = {}): HallRun => run({ id: 0, phase: "choose", players: [], watching: true, ...more }, { cells: cells() });
const invite = (...players: string[]): HallInvite => ({ id: 5, players: players.map((a) => ({ address: a, name: a.toLowerCase() })), joined: players.includes("ADA"), mine: players[0] === "ADA" });
const lobby = (more: Partial<HallLobby> = {}): { kind: "lobby"; lobby: HallLobby } => ({ kind: "lobby", lobby: { game: "color-call", min: 2, max: 8, here: 1, people: [], invites: [], runs: [], ...more } });
const results = { dropped: false, record: false, trail: [], standing: null };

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
    requestRenderFor: vi.fn(), overlayView: () => ({ scene, bufferHeight: 900, camera: { top: 9, bottom: -9, zoom: 1 }, requestAmbientFrame }), setWalkHeld: vi.fn(), forgetWalkGoal: vi.fn(), walkToTile: vi.fn((_x: number, _z: number) => true), getWalkGoal: () => null, setDoors: vi.fn((_: unknown) => {}), setStageView: vi.fn(),
    getAvatarIdenticonSprite: (a: string) => bodies.get(a) ?? null, avatarIdenticonDiameter: () => 1, getWorldScreenPosition: () => null,
    playerCardAnchor: (a: string) => (bodies.has(a) ? { x: 100, y: 50 } : null),
  };
  const sent: Array<Record<string, unknown>> = [];
  const host = {
    parent: document.body, game: game as unknown as Game, self: () => "ADA", token: () => "",
    send: (m: object) => (sent.push(m as Record<string, unknown>), true),
    toast: vi.fn(), join: vi.fn(), follow: vi.fn(), opened: vi.fn(), closed: vi.fn(), playerMade: vi.fn(), cue: vi.fn(), countIn: vi.fn(),
    outOf: vi.fn(), covered: vi.fn(() => false),
  };
  const ui = (hall = createHall(host));
  const get = (m: object): void => ui.receive({ type: "hall", ...m } as ServerMessage);
  const games = (more: Partial<HallCard> = {}): void => get({ kind: "games", games: [card(more)], dayEndsInMs: 3_600_000, doorways: [{ game: "color-call", at: { x: 0, z: 0 }, front: { x: 0, z: 1 } }] });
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
/** What a test leaves open would hear the keys of the next one. */
let hall: ReturnType<typeof createHall> | null = null;
afterEach(() => {
  hall?.dispose();
  hall = null;
  closeWindows();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("what both sides have to agree on", () => {
  it("is the same", () => {
    expect([SIDE, [...COLORS]]).toEqual([server.SIDE, [...server.COLORS]]);
    expect(EXPERIENCE_HALL_ROOM_ID).toBe(SERVER_HALL);
    expect(HALL_CHEERS).toEqual(SERVER_CHEERS);
    expect(LOBBY_AREA).toEqual(lobbyFloor(0).bounds);
    expect(Math.min(...standOf(server.colorCall.layout(true)).map((s) => Math.min(s.x, s.z)))).toBe(-STAND);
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
      ...HALL_GAMES.flatMap((g) => [`hall.game.${g.id}`, `hall.about.${g.id}`, ...[1, 2, 3].flatMap((n) => [`hall.how.${g.id}.${n}`, ...(GAMES[g.id].info.together ? [`hall.how.${g.id}.together.${n}`] : [])])]),
      ...["walk", "run", "push", "point"].flatMap((k) => [`hall.how.${k}.keys`, `hall.how.${k}.touch`]),
      ...COLORS.map((_, i) => `hall.cc.color.${i}`),
      ...["call", "memory", "cracks"].map((k) => `hall.cc.next.${k}`),
      ...["wait", "look", "safe"].map((k) => `hall.cc.cracks.${k}`),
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

  it("starts alone, the challenge of the day, or goes to the others", () => {
    const { ui, get, goTo, games, press, sent, has } = setup();
    ui.open();
    games();
    press("game-color-call");
    press("play");
    expect(sent.at(-1)).toMatchObject({ op: "play", game: "color-call", mode: "alone" });
    press("mode-daily");
    press("play");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "daily" });
    games({ dailyDone: true });
    expect(document.querySelector<HTMLButtonElement>('[data-id="play"]')!.disabled).toBe(true);
    press("mode-together");
    expect(document.querySelector('[data-id="play"]')!.textContent).toBe("hall.invite.ask");
    games({ waiting: 2 });
    expect(document.querySelector('[data-id="play"]')!.textContent).toBe("hall.invite.join");
    press("play");
    expect(sent.filter((m) => m["op"] === "play").at(-1)).toMatchObject({ mode: "together" });
    expect(has("play"), "the window made room").toBe(false);
    // Nobody waits there: the next thing is to ask somebody.
    goTo("xp-1");
    get(lobby({ invites: [invite("ADA")] }));
    get({ kind: "run", run: bare() });
    ui.frame(0);
    expect(has("close-people")).toBe(true);
  });

  it("says how a game goes when they ask, and never by itself", () => {
    const { ui, games, press, sent, text, has } = setup();
    ui.open();
    games();
    press("game-color-call");
    press("play");
    expect([sent.at(-1), has("go")]).toEqual([expect.objectContaining({ op: "play", mode: "alone" }), false]);
    press("how");
    expect(text(".cwx-info li").split("|")).toEqual([1, 2, 3].map((n) => `hall.how.color-call.${n}`));
    press("go");
    expect([has("go"), sent.filter((m) => m["op"] === "play").length], "it only closes").toEqual([false, 1]);
  });

  it("closes with Enter while it says how a game goes, and the room behind it hears nothing", () => {
    const { ui, games, press, has } = setup();
    const heard = vi.fn();
    window.addEventListener("keydown", heard);
    ui.open();
    games();
    press("game-color-call");
    press("how");
    for (const code of ["KeyW", "Enter"]) document.body.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true }));
    window.removeEventListener("keydown", heard);
    expect(has("go")).toBe(false);
    expect(heard).not.toHaveBeenCalled();
  });

  it("shows how a game goes instead of telling it", () => {
    const { ui, games, press } = setup();
    const label = (): Array<string | null> => [...document.querySelectorAll(".cwx-demo:not([aria-hidden])")].map((e) => e.getAttribute("aria-label"));
    ui.open();
    games();
    press("game-color-call");
    expect(label(), "read out to whoever does not see it").toEqual(["hall.about.color-call"]);
    const picture = document.querySelector(".cwx-win button.cwx-demo");
    games({ playing: 3 });
    expect(document.querySelector(".cwx-win button.cwx-demo"), "goes on where it was").toBe(picture);
  });

  it("goes straight to the others when somebody waits", () => {
    const { ui, games, press, text } = setup();
    ui.open();
    games({ waiting: 1 });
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

  it("opens again when they click the door they stand in", () => {
    const { ui, games, goTo, stand, has, game } = setup();
    goTo(EXPERIENCE_HALL_ROOM_ID);
    games();
    stand(0, 0);
    ui.frame(0);
    ui.close();
    const doors = game.setDoors.mock.lastCall![0] as { here(): void };
    doors.here();
    expect(has("play")).toBe(true);
    goTo("chamber");
    ui.frame(0);
    expect(game.setDoors, "no doors anywhere else").toHaveBeenLastCalledWith(null);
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

describe("the lobby", () => {
  const away = { ...invite("BOB", "CY"), game: "color-call", max: 8 } as const;
  const face = (address: string) => ({ address, name: address.toLowerCase() });
  /** In the lobby of the game, with its floor. */
  function inside() {
    const s = setup();
    s.games();
    s.goTo("xp-1");
    s.get(lobby());
    s.get({ kind: "run", run: bare() });
    s.ui.frame(0);
    return s;
  }

  it("is known in the room they left, where everybody can come after them or say no", () => {
    const { get, press, has, sent, text, goTo } = setup();
    get({ kind: "invite", invite: away });
    expect(text(".cwc-chip")).toContain('hall.invite.from {"name":"bob","game":"hall.game.color-call"}');
    press("join");
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 5 });
    press("hide");
    get({ kind: "invite", invite: { ...away, ...invite("BOB", "CY", "DI") } });
    expect(has("join"), "not again for the same invite").toBe(false);
    get({ kind: "invite", invite: { ...away, id: 6 } });
    expect(has("join")).toBe(true);
    goTo("r1");
    expect(has("join"), "gone in another room until the server says it again").toBe(false);
  });

  it("lets them walk about and chat next to the ways to play", () => {
    const { game, text, press, sent, get, has, games } = inside();
    expect([document.body.className, text(".cwx-mode")]).toEqual(["hud--game hud--lobby", "hall.mode.alone|hall.mode.daily|hall.mode.together"]);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(false);
    expect(game.setStageView).toHaveBeenLastCalledWith(expect.objectContaining({ area: { minX: -STAND, maxX: 4, minZ: -STAND, maxZ: 4 } }));
    expect(text(".cwx-alone:not([hidden])"), "there is no game yet").toBe("");
    press("way-together");
    expect([text('[aria-selected="true"]'), text(".cwx-board")], "how many can play").toEqual(["hall.mode.together", expect.stringContaining('hall.players {"min":2,"max":8}')]);
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "play", game: "color-call", mode: "together" });
    games({ dailyDone: true, today: { points: 40, place: 2, of: 5 } });
    press("way-daily");
    const go = document.querySelector<HTMLButtonElement>('[data-id="go"]')!;
    expect([go.disabled, text(".cwx-board .is-me")]).toEqual([true, "2hall.you40"]);
    press("way-alone");
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "alone" });
    get(lobby({ invites: [invite("BOB")] }));
    expect([has("join"), !!document.querySelector('[data-id="way-together"].is-calling')], "somebody waits, and that is seen from everywhere").toEqual([true, true]);
  });

  it("has the best of each way to play, and how it goes in the same place", () => {
    const { get, text, press, sent } = inside();
    expect(sent.at(-1), "asked for once").toMatchObject({ op: "boards", game: "color-call" });
    const best = (n: number, more = {}) => Array.from({ length: n }, (_, i) => ({ name: `p${i}`, points: 900 - i, ...more }));
    get({ kind: "boards", game: "color-call", boards: { alone: best(9), daily: best(1), together: [], yesterday: null } });
    expect(text(".cwx-board > li").split("|")).toEqual(["1p0900", "2p1899", "3p2898", "4p3897", "5p4896"]);
    press("way-daily");
    expect(text(".cwx-board > li").split("|")[0]).toBe("1p0900");
    press("how");
    expect([text(".cwx-page li").split("|").length, text(".cwx-board"), text('[data-id="how"]')]).toEqual([3, "", "hall.scores"]);
    press("way-alone");
    expect(text(".cwx-board > li").split("|").length, "another way, and its results").toBe(5);
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "alone" });
  });

  it("begins with one press, also the first time, and says how it goes only when asked", () => {
    const { text, press, ops, sent } = inside();
    press("how");
    expect([ops().includes("play"), text(".cwx-page li").split("|").length]).toEqual([false, 3]);
    press("how");
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "alone" });
  });

  it("leads from a game to its lobby, also in the middle of it, and from there out", () => {
    const { get, press, sent } = inside();
    get({ kind: "run", run: run({ mode: "alone" }) });
    press("leave");
    expect(sent.at(-1)).toMatchObject({ op: "choose" });
    get({ kind: "run", run: null });
    get({ kind: "run", run: bare() });
    press("leave");
    expect(sent.at(-1)).toMatchObject({ op: "leave" });
  });

  it("asks a guest to sign in for what takes an account, and lets them come along where they may", () => {
    const signIn = vi.fn();
    const s = setup();
    hall?.dispose();
    hall = null;
    const ui = createHall({ ...s.host, signIn });
    try {
      const get = (m: object): void => ui.receive({ type: "hall", ...m } as ServerMessage);
      get({ kind: "games", games: [card()], dayEndsInMs: 3_600_000, doorways: [] });
      s.goTo("xp-1");
      ui.receive({ type: "welcome", roomId: "xp-1" } as ServerMessage);
      get(lobby());
      get({ kind: "run", run: bare() });
      ui.frame(0);
      for (const way of ["way-daily", "way-together"]) {
        s.press(way);
        expect(s.text(".cwx-go")).toBe("guest.signIn");
        s.press("go");
      }
      expect([signIn.mock.calls.length, s.ops()]).toEqual([2, expect.not.arrayContaining(["play"])]);
      localStorage.setItem("nspace_guest_bests_v1", '{"color-call":300}');
      s.press("way-alone");
      s.press("go");
      expect(s.sent.at(-1), "the server is told what there is to beat").toMatchObject({ op: "play", mode: "alone", best: 300 });
      get(lobby({ invites: [{ ...invite("BOB"), guests: true }] }));
      expect([s.text(".cwx-lobby__guests"), s.has("join")], "to them it is just a game").toEqual(["", true]);
    } finally {
      ui.dispose();
    }
  });

  it("keeps games with guests apart, and lets whoever invites open theirs", () => {
    const { get, text, sent, press } = inside();
    press("way-together");
    get(lobby({ guests: true, invites: [{ ...invite("BOB"), guests: true }, { ...invite("CY"), id: 6 }] }));
    expect(text(".cwx-lobby__guests")).toBe("hall.guests");
    const order = [...document.querySelectorAll(".cwx-invite, .cwx-lobby__guests")].map((e) => (e.matches("h3") ? "guests" : e.textContent!.includes("cy") ? "cy" : "bob"));
    expect(order).toEqual(["cy", "guests", "bob"]);
    get(lobby({ guests: true, invites: [invite("ADA")] }));
    press("find");
    const box = document.querySelector<HTMLInputElement>(".cwx-in__guests input")!;
    expect(box.checked, "nobody has said yes yet").toBe(false);
    box.click();
    expect(sent.at(-1)).toMatchObject({ op: "guests", on: true });
    get(lobby({ invites: [invite("ADA")] }));
    expect(document.querySelector(".cwx-in__guests"), "not while guests cannot play at all").toBeNull();
  });

  it("lets whoever invites change the game, share it and take somebody out, and shows the others what is different", () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const { get, text, press, has, sent } = inside();
    const code = "color-call-0123456789ab";
    for (const id of [5, 6]) {
      // Also in the next one, where the same buttons stand.
      get(lobby({ invites: [{ ...invite("ADA", "BOB"), id, code }] }));
      press("settings");
      press("pace-60");
      expect(sent.at(-1)).toMatchObject({ op: "rules", rules: { pace: 60 } });
      const seed = document.querySelector<HTMLInputElement>(".cwx-rules__seed")!;
      seed.value = "Friday <night>";
      seed.dispatchEvent(new Event("input"));
      expect(seed.value).toBe("Friday night");
      press("rules-done");
      expect(sent.at(-1)).toMatchObject({ op: "rules", rules: { pace: 60, seed: "Friday night" } });
      expect([has("start"), has("rules-done")]).toEqual([true, false]);
      get(lobby({ invites: [{ ...invite("ADA", "BOB"), id, code, rules: { pace: 60, seed: "Friday night" } }] }));
      press("people");
      expect(text(".cwx-in__rules > span")).toBe("hall.rule.pace ×0.6|hall.rule.seed Friday night");
      press("close-people");
      press("settings");
      press("usual");
      expect(sent.at(-1)).toEqual({ type: "hall", op: "rules", rules: {} });
      press("rules-done");
      get(lobby());
    }
    get(lobby({ invites: [{ ...invite("ADA", "BOB"), code }] }));
    press("people");
    press("share");
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/?join=${code}`);
    const before = sent.length;
    press("out-BOB");
    expect([sent.length, text('[data-id="out-BOB"]')]).toEqual([before, "hall.remove.sure"]);
    vi.advanceTimersByTime(4000);
    vi.useRealTimers();
    press("out-BOB");
    press("out-BOB");
    expect(sent.at(-1)).toMatchObject({ op: "remove", address: "BOB" });
    // Bob sees what it is, and can change none of it.
    get(lobby({ invites: [{ ...invite("BOB", "ADA"), code, rules: { pace: 60 } }] }));
    expect([text(".cwx-in__rules > span"), has("settings"), has("share"), has("out-BOB")]).toEqual(["hall.rule.pace ×0.6", false, true, false]);
  });

  it("goes back through the days that are over, and shows how it went", () => {
    const { get, text, press, has, sent } = inside();
    const rows = (n: number, more = {}) => Array.from({ length: n }, (_, i) => ({ name: `p${i}`, points: 90 - i, me: false, ...more }));
    get({ kind: "boards", game: "color-call", boards: { alone: [{ name: "ada", points: 9, me: true, replay: 41 }], daily: [], together: [], yesterday: null, games: [{ name: "bob", points: 70, me: false, replay: 42, players: 8 }] } });
    press("replay-41");
    expect(sent.at(-1)).toMatchObject({ op: "replay", id: 41 });
    press("way-daily");
    press("more");
    expect(sent.at(-1)).toEqual({ type: "hall", op: "history", game: "color-call" });
    get({ kind: "history", game: "color-call", more: true, days: [{ day: "2026-12-30", rows: rows(5, { replay: 7 }), me: { points: 3, place: 9, of: 9 }, of: 9 }] });
    expect(document.querySelectorAll(".cwx-day .cwx-board > li").length, "the best five, and this player").toBe(6);
    press("earlier");
    expect(sent.at(-1)).toMatchObject({ op: "history", before: "2026-12-30" });
    get({ kind: "history", game: "color-call", more: false, days: [{ day: "2026-12-28", rows: rows(1), me: null, of: 1 }] });
    expect([document.querySelectorAll(".cwx-day").length, has("earlier")]).toEqual([2, false]);
    press("how");
    press("way-together");
    press("more");
    expect(text(".cwx-page .cwx-board > li")).toContain('bob70hall.games.of {"n":8}');
    press("replay-42");
    expect(sent.at(-1)).toMatchObject({ op: "replay", id: 42 });
    get({ kind: "note", note: "noReplay" });
    expect(text(".cwx-lobby__says")).toBe("hall.note.noReplay");
  });

  it("leaves the results there for whoever joins, and says how it goes with others when they ask", () => {
    const { ui, get, sent, text, press } = inside();
    get(lobby({ game: "hidden-path", invites: [invite("BOB")] }));
    ui.called("join", 5);
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 5 });
    get(lobby({ game: "hidden-path", invites: [invite("BOB", "ADA")] }));
    get({ kind: "run", run: null });
    expect([document.querySelector(".cwx-lobby.is-how"), text(".cwx-info:not([hidden]) li")]).toEqual([null, ""]);
    press("how-it-goes");
    expect(text(".cwx-sheet li").split("|")).toEqual([1, 2, 3].map((n) => `hall.how.hidden-path.together.${n}`));
    get({ kind: "run", run: run({ phase: "ready" }) });
    expect(text(".cwx-sheet li")).toBe("");
  });

  it("shows an invite over the head of whoever raised it, and who is in", () => {
    const { ui, get, text, press, sent, has } = inside();
    get(lobby({ invites: [invite("BOB", "CY")] }));
    expect(ui.calls()).toEqual([expect.objectContaining({ kind: "hall", address: "BOB", isSelf: false, joined: false, party: ["BOB", "CY"], x: 100, hall: expect.objectContaining({ id: 5, ready: true, full: false }) })]);
    ui.called("join", 5);
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 5 });
    const join = document.querySelector(".cwx-lobby__list .cwx-invite");
    get(lobby({ invites: [invite("BOB", "CY", "DI")] }));
    expect(document.querySelector(".cwx-lobby__list .cwx-invite"), "a press on it does not get lost").toBe(join);

    get(lobby({ here: 2, invites: [invite("BOB", "ADA")] }));
    expect([text(".cwx-dock__says"), has("start"), has("way-alone")]).toEqual(['hall.here.mine: hall.invite.count {"n":2,"max":8}hall.invite.owner {"name":"bob"}', false, false]);
    press("people");
    expect(text(".cwx-in__people li")).toBe("bob|ada");
    press("leave");
    expect(sent.at(-1), "one step back is the title that they came from").toMatchObject({ op: "quit" });

    // Bob has gone: now it is theirs, and it takes one more.
    get(lobby({ invites: [invite("ADA")] }));
    expect([has("start"), has("find"), text(".cwx-dock__says"), document.querySelectorAll(".cwx-in .is-free").length]).toEqual([false, true, expect.stringContaining('hall.here.left {"name":"bob"}'), 1]);
    get(lobby({ here: 2, invites: [invite("ADA", "CY")] }));
    const start = document.querySelector('[data-id="start"]');
    get(lobby({ here: 3, invites: [invite("ADA", "CY", "DI")] }));
    expect([document.querySelector('[data-id="start"]') === start, text(".cwx-dock__says")]).toEqual([true, expect.stringContaining('hall.here.came {"name":"di"}')]);
    // The list lies over the bar on a phone, so it can be started there as well.
    press("start-here");
    press("start");
    expect(sent.slice(-2).map((m) => m["op"])).toEqual(["start", "start"]);
  });

  it("says who comes and goes, who is asked and who cannot come, and what is not as usual", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const { get, text } = inside();
    const says = (): string => text(".cwx-dock__text > span");
    const eve = { address: "EVE", name: "eve", does: "away" as const, friend: true as const };
    get(lobby({ invites: [invite("ADA")], people: [{ ...eve, ask: "can" }] }));
    expect(says()).toBe('hall.invite.more {"n":1}');
    get(lobby({ invites: [invite("ADA")], people: [{ ...eve, ask: "asked" }] }));
    expect(says()).toBe('hall.here.sent {"name":"eve"}');
    vi.advanceTimersByTime(6_000);
    expect(says(), "it is still to be answered").toBe('hall.here.sent {"name":"eve"}');
    get(lobby({ invites: [invite("ADA")], people: [{ ...eve, ask: "asked", busy: true }] }));
    expect(says()).toBe("eve: hall.here.later");
    get(lobby({ invites: [invite("ADA")], people: [{ ...eve, ask: "can" }] }));
    expect(says(), "and then again what they wait for").toBe('hall.invite.more {"n":1}');
    get(lobby({ invites: [invite("ADA")], people: [{ ...eve, ask: "no" }] }));
    expect(says()).toBe('hall.here.cannot {"name":"eve"}');
    get(lobby({ here: 2, invites: [invite("ADA", "CY")] }));
    expect(says()).toBe('hall.here.came {"name":"cy"}');
    get(lobby({ here: 2, invites: [{ ...invite("ADA", "CY"), rules: { lives: 1 } }] }));
    expect(text(".cwx-dock__rules")).toBe("hall.rule.lives 1hall.rules.noWins");
    expect(says(), "they have changed it themselves").toBe('hall.here.came {"name":"cy"}');
    const theirs = { ...invite("CY", "ADA"), id: 6 };
    get(lobby({ here: 2, invites: [theirs] }));
    get(lobby({ here: 2, invites: [{ ...theirs, rules: { lives: 5 } }] }));
    expect(says(), "whoever did not change it hears of it").toBe('hall.here.ruled {"name":"cy"}');
    vi.useRealTimers();
  });

  it("leads whoever came right into a game from their room back to it, and not to a title they have never seen", () => {
    const { ui, get, goTo, press, sent, text } = setup();
    goTo("xp-1");
    get(lobby({ here: 2, invites: [invite("BOB", "ADA")] }));
    get({ kind: "run", run: bare() });
    ui.frame(0);
    expect(text(".cwx-dock__says")).toContain("hall.here.mine");
    press("leave");
    expect(sent.at(-1)).toMatchObject({ op: "leave" });
  });

  it("says whom the large button leads to, and lets them have a game of their own instead", () => {
    const { get, text, press, sent, has } = inside();
    get(lobby({ here: 1 }));
    press("way-together");
    expect([text(".cwx-go"), has("own")]).toEqual(["hall.invite.ask", false]);
    get(lobby({ here: 2, invites: [invite("BOB")] }));
    expect(text(".cwx-go")).toBe('hall.invite.to {"name":"bob"}');
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 5 });
    press("own");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "together", own: true });
    // Both have one: the other one is a press away.
    get(lobby({ here: 2, invites: [invite("ADA"), { ...invite("BOB"), id: 6 }] }));
    expect(text(".cwx-dock__too")).toContain('hall.invite.too {"name":"bob"}');
    press("too");
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 6 });
  });

  it("says who still looks at the results, and when it goes on by itself", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const { ui, get, text } = inside();
    const says = (): string => text(".cwx-dock__text > span");
    const mine = invite("ADA");
    get(lobby({ here: 2, invites: [{ ...mine, looks: [{ address: "BOB", name: "bob" }] }] }));
    expect(says()).toBe('hall.here.still {"n":1,"name":"bob"}');
    get(lobby({ here: 2, invites: [{ ...mine, startsInMs: 2900 }] }));
    expect(says()).toBe('hall.over.starts {"n":3}');
    vi.advanceTimersByTime(1000);
    ui.frame(0);
    expect(says(), "it is counted down here").toBe('hall.over.starts {"n":2}');
    get(lobby({ here: 2, invites: [mine] }));
    expect(says()).toBe('hall.invite.more {"n":1}');
    vi.useRealTimers();
  });

  it("goes to whom the button named, also when they have begun just before it was pressed", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const { get, press, sent } = inside();
    get(lobby({ here: 2, invites: [invite("BOB")] }));
    get(lobby({ here: 2 }));
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 5 });
    vi.advanceTimersByTime(2000);
    press("go");
    expect(sent.at(-1)).toMatchObject({ op: "play", mode: "together" });
    vi.useRealTimers();
  });

  it("says on the title who asks, in the row of their game, and lets them say no", () => {
    const { get, text, press, sent, has } = inside();
    const by = { address: "BOB", name: "bob" };
    get(lobby({ here: 2, invites: [invite("BOB")] }));
    get({ kind: "invite", invite: { ...invite("BOB"), game: "color-call", max: 8, by } });
    expect([text(".cwx-invite.is-asked .cwx-row__text span"), document.querySelector<HTMLElement>(".cwx-ask")!.hidden]).toEqual(['hall.ask {"name":"bob"}', true]);
    press("no");
    expect(sent.at(-1)).toMatchObject({ op: "decline", id: 5 });
    expect([has("no"), document.querySelector(".is-asked")]).toEqual([false, null]);
  });

  it("counts who is in the game, and opens a list of whom they can join or invite", () => {
    const { get, text, press, sent, has } = inside();
    get(lobby());
    expect(text(".cwx-pill")).toBe("hall.here.invite");
    const people = [
      { address: "CY", name: "cy", does: "looks" as const, ask: "can" as const },
      { address: "DI", name: "di", does: "plays" as const },
      { address: "EVE", name: "eve", does: "away" as const, friend: true as const, ask: "can" as const },
      { address: "FAY", name: "fay", does: "away" as const, friend: true as const, ask: "asked" as const, busy: true as const },
      { address: "GUS", name: "gus", does: "near" as const, ask: "no" as const },
    ];
    get(lobby({ here: 4, people, invites: [invite("BOB")] }));
    expect(text(".cwx-pill")).toBe('hall.here {"n":4,"game":"hall.game.color-call"}');
    press("people");
    expect([...document.querySelectorAll(".cwx-sheet .cwx-row")].map((r) => r.textContent)).toEqual([
      'bobhall.here.open {"n":1,"max":8}hall.invite.join', "cyhall.here.lookshall.here.ask", "dihall.here.plays", "evehall.here.awayhall.here.ask",
      "fayhall.here.laterhall.here.asked", "gushall.here.soonhall.ask.no",
    ]);
    expect(text(".cwx-sheet h4")).toBe("hall.here.friends|hall.here.near");
    const ask = [...document.querySelectorAll<HTMLButtonElement>('.cwx-sheet [data-id="ask"]')];
    ask[0]!.click();
    expect(sent.at(-1)).toMatchObject({ op: "ask", address: "CY" });
    get(lobby({ here: 4, people: people.map((p) => (p.address === "CY" ? { ...p, ask: "asked" as const } : p)), invites: [invite("ADA"), { ...invite("BOB"), id: 6 }] }));
    expect(text('.cwx-sheet [data-id="ask"]:disabled')).toBe("hall.here.asked|hall.here.asked|hall.ask.no");
    press("join");
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 6 });
    // Whoever goes on beside it is done with it.
    window.dispatchEvent(new Event("pointerdown"));
    expect(has("close-people")).toBe(false);
    // Nobody else anywhere: there is still the link.
    get(lobby());
    press("people");
    expect([text(".cwx-sheet__none"), has("share")]).toEqual(["hall.here.nobody", true]);
  });

  it("asks on the title and on the results when somebody wants just them", () => {
    const { get, text, press, sent } = inside();
    get(lobby());
    const asks = { ...invite("BOB"), id: 9, game: "vault" as const, max: 4, by: { address: "BOB", name: "bob" } };
    get({ kind: "invite", invite: { ...asks, by: undefined } });
    expect(text(".cwx-ask"), "an invite for everybody is on the title anyway").toBe("");
    get({ kind: "invite", invite: asks });
    expect(text(".cwx-ask p")).toBe('hall.ask {"name":"bob"}hall.game.vault · hall.invite.count {"n":1,"max":4}');
    press("yes");
    expect(sent.at(-1)).toMatchObject({ op: "join", id: 9 });
    press("no");
    expect(sent.at(-1)).toMatchObject({ op: "decline", id: 9 });
    expect(text(".cwx-ask")).toBe("");
  });

  it("is where a game of others is watched and cheered for, and says who won", () => {
    const { ui, get, text, press, sent, game, has } = inside();
    const others = [{ address: "BOB", name: "Bob", me: false, out: false, points: 0, gained: 0 }, { address: "CY", name: "Cy", me: false, out: false, points: 0, gained: 0 }];
    get({ kind: "run", run: run({ watching: true, players: others }) });
    ui.frame(0);
    expect([text(".cwx-task"), document.body.className, has("way-alone")]).toEqual([expect.stringContaining("hall.cc.color.1"), "hud--game hud--lobby", true]);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(false);
    expect(ui.playing()).toBe(false);
    press("cheer-1");
    press("cheer-1");
    expect(sent.filter((m) => m["op"] === "cheer")).toEqual([{ type: "hall", op: "cheer", cheer: 1 }]);
    get({ kind: "run", run: run({ watching: true, phase: "over", players: others, results: { ...results, rows: [row("BOB", { points: 9 }), row("CY", { place: 2 })] } }) });
    expect([text(".cwx-task"), document.querySelector<HTMLElement>(".cwx-over")!.hidden]).toEqual(['hall.won {"name":"BOB"}', true]);
    get({ kind: "run", run: bare() });
    expect(text(".cwx-alone:not([hidden])")).toBe("");
  });

  it("takes in whoever is out while the others go on", () => {
    const { ui, get, text, has, game } = inside();
    get({ kind: "run", run: run() });
    ui.frame(0);
    expect([document.body.className, has("cheer-0"), ui.playing()]).toEqual(["hud--game", false, true]);
    const [ada, bob] = run().players;
    const cy = { ...bob!, address: "CY" };
    get({ kind: "run", run: run({ players: [{ ...ada!, out: true }, bob!, cy] }) });
    ui.frame(0);
    expect([document.body.className, has("cheer-0"), has("way-alone")], "there is nothing to choose until it is over").toEqual(["hud--game hud--lobby hud--out", true, false]);
    expect(text(".cwx-lobby__out")).toBe("hall.out.cheer");
    expect(text(".cwx-task")).toContain("hall.cc.color.1");
    expect(game.setStageView).toHaveBeenLastCalledWith(expect.objectContaining({ area: expect.objectContaining({ minX: -STAND }) }));
  });

  it("lets those who play see who cheers, but not too much of it", () => {
    const { ui, get, goTo } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run() });
    ui.frame(0);
    for (let i = 0; i < 20; i++) get({ kind: "cheer", cheer: 2, ...face("BOB") });
    get({ kind: "cheer", cheer: 99, ...face("BOB") });
    const seen = [...document.querySelectorAll(".cwx-rain > span")];
    expect([seen.length < 10, seen[0]!.textContent, !!seen[0]!.querySelector("img")]).toEqual([true, HALL_CHEERS[2], true]);
  });

  it("lists games in worlds of their own to watch, and leads back from there", () => {
    const { ui, get, goTo, games, press, sent } = setup();
    games();
    goTo("xp-1");
    get(lobby({ game: "crossfire", runs: [{ id: 9, players: [face("BOB"), face("CY")] }] }));
    ui.frame(0);
    press("way-together");
    press("watch");
    expect(sent.at(-1)).toMatchObject({ op: "watch", id: 9 });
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
    const { ui, get, goTo, text, game, bodies } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run({}, { step: "look", call: -1 }) });
    ui.frame(0);
    expect(text(".cwx-task")).toBe("hall.cc.memory.look");
    get({ kind: "run", run: run({}, { cells: cells() }) });
    ui.frame(0);
    expect(text(".cwx-task")).toContain("hall.cc.color.1");
    const card = document.querySelector(".cwx-task");
    get({ kind: "run", run: run({}, { cells: cells(), leftMs: 700 }) });
    expect(document.querySelector(".cwx-task"), "the card stands still while it says the same").toBe(card);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(false);
    get({ kind: "run", run: run({}, { step: "show" }) });
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(true);
    get({ kind: "run", run: run({ players: [{ address: "ADA", name: "Ada", me: true, out: false, points: 120, gained: 120 }, { address: "BOB", name: "Bob", me: false, out: true, points: 0, gained: 0 }] }, { step: "drop", cells: cells("."), fell: ["BOB"] }) });
    expect([text(".cwx-task"), !!document.querySelector(".cwx-task.is-wordless canvas")]).toEqual(["+120", true]);
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(true);
    vi.spyOn(performance, "now").mockReturnValue(performance.now() + 700);
    ui.frame(0);
    expect(bodies.get("BOB")!.position.y).toBeLessThan(-1);
    expect(bodies.get("ADA")!.position.y).toBe(0);
    get({ kind: "run", run: run({}, { step: "back", cells: cells() }) });
    expect(bodies.get("BOB")!.position.y, "stands again").toBe(0.5);
  });

  it("walks with the keys, but not while the floor falls", () => {
    const { ui, get, goTo, game } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run({}, { cells: cells() }) });
    ui.frame(0);
    const press = (code: string): boolean => window.dispatchEvent(new KeyboardEvent("keydown", { code, cancelable: true }));
    press("KeyW");
    expect(game.walkToTile.mock.calls).toEqual([[5, 4]]);
    get({ kind: "run", run: run({}, { step: "show" }) });
    press("KeyW");
    expect(game.walkToTile).toHaveBeenCalledOnce();
  });

  it("walks with the keys in the lobby and in the hall, but not behind a window", () => {
    const { ui, get, goTo, games, game, press: click } = setup();
    const press = (code: string): boolean => window.dispatchEvent(new KeyboardEvent("keydown", { code, cancelable: true }));
    press("KeyW");
    expect(game.walkToTile, "nowhere else").not.toHaveBeenCalled();
    goTo(EXPERIENCE_HALL_ROOM_ID);
    games();
    ui.frame(0);
    press("KeyW");
    expect(game.walkToTile).toHaveBeenCalledTimes(1);
    ui.open();
    press("KeyW");
    ui.close();
    expect(game.walkToTile).toHaveBeenCalledTimes(1);
    goTo("xp-1");
    get(lobby());
    get({ kind: "run", run: bare() });
    ui.frame(0);
    press("KeyW");
    expect(game.walkToTile).toHaveBeenCalledTimes(2);
    click("how");
    click("leave");
    ui.open();
    press("KeyW");
    expect(game.walkToTile).toHaveBeenCalledTimes(2);
  });

  it("says why it goes on or ends when everybody falls, and which color it was to those who watch", () => {
    const { ui, get, goTo, text } = setup();
    goTo("xp-1");
    const said = (more: Partial<HallRun>, view: Partial<HallRun["view"]>): string => {
      get({ kind: "run", run: run(more, { step: "drop", cells: cells("."), ...view }) });
      ui.frame(0);
      return text(".cwx-task");
    };
    expect(said({}, { fell: ["ADA", "BOB"], again: true })).toBe("hall.cc.again");
    expect(said({}, { fell: ["ADA", "BOB"] })).toBe("hall.cc.allFell");
    expect(said({}, { fell: ["ADA"] })).toBe("hall.cc.fell");
    expect(said({ mode: "alone", players: run().players.slice(0, 1) }, { fell: ["ADA"] })).toBe("hall.cc.fell");
    get(lobby());
    expect(said({ watching: true, players: run().players.map((p) => ({ ...p, me: false })) }, { fell: ["ADA"] })).toBe("hall.cc.color.1");
  });

  it("says whether the own tile stays when the floor cracks, also after a step", () => {
    const { ui, get, goTo, text, bodies } = setup();
    goTo("xp-1");
    const floor = cells().split("");
    floor[40] = "x";
    get({ kind: "run", run: run({}, { kind: "cracks", call: -1, cells: cells() }) });
    ui.frame(0);
    expect(text(".cwx-task")).toBe("hall.cc.cracks.wait");
    get({ kind: "run", run: run({}, { kind: "cracks", call: -1, cells: floor.join("") }) });
    expect(text(".cwx-task.is-bad")).toBe("hall.cc.cracks.look");
    bodies.get("ADA")!.parent!.position.x = 1;
    ui.frame(0);
    expect(text(".cwx-task.is-good")).toBe("hall.cc.cracks.safe");
  });

  it("says so when a run alone had no points", () => {
    const { ui, get, goTo, text } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run({ mode: "alone" }) });
    ui.frame(0);
    get({ kind: "run", run: run({ mode: "alone", phase: "over", results: { dropped: false, record: false, trail: [], standing: null, rows: [row("ADA", { tile: 7 })] } }) });
    expect([text(".cwx-over__head strong"), text(".cwx-over .cwx-facts")]).toEqual(["hall.over.none", 'hall.round {"n":1}']);
  });

  it("says that several share the first place, and why a game does not count", () => {
    const of = (more: Partial<HallRun>, rows: HallResultRow[], dropped = false) => endingOf(run({ phase: "over", results: { dropped, record: false, trail: [], standing: null, rows }, ...more }));
    const ada = row("ADA", { points: 5 });
    expect(of({}, [ada, row("BOB", { points: 5 })]).title).toBe("hall.over.tie");
    expect(of({}, [ada, row("BOB", { place: 2 })]).title).toBe("hall.over.won");
    expect(of({}, [row("ADA"), row("BOB")]).title, "nobody wins by doing nothing").toBe("hall.over.none");
    const left = (...them: string[]) => endingOf(run({ phase: "over", results: { dropped: true, record: false, trail: [], standing: null, rows: [], with: them.map((a) => ({ address: a, name: a })) } })).title;
    expect([left("BOB"), left("BOB", "CY")]).toEqual(['hall.here.left {"name":"BOB"}', "hall.over.dropped"]);
    expect(of({ rules: { lives: 1 } }, [row("ADA"), row("BOB", { place: 2 })]).facts).toEqual(["hall.rules.forFun"]);
    expect(of({}, [row("ADA"), row("BOB", { place: 2, left: true })], true).facts).toEqual(["hall.over.droppedAbout"]);
  });

  it("says how many islands are behind them, once there is one", () => {
    const facts = (steps: number): readonly string[] => endingOf(run({ game: "long-run", mode: "alone", phase: "over", results: { dropped: false, record: false, trail: [], standing: null, rows: [row("ADA", { points: 60, steps })] } })).facts;
    expect([facts(0), facts(22)]).toEqual([[], ['hall.over.islands {"n":22}']]);
  });

  it("shows the results, and goes again or back", async () => {
    const { ui, get, goTo, press, sent, text, game, host } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run() });
    ui.frame(0);
    const results = { dropped: false, record: false, trail: [1, 2], standing: { points: 3, place: 1, of: 9 }, rows: [row("ADA", { place: 1, points: 900, steps: 2 }), row("BOB", { place: 2, points: 700, left: true })] };
    get({ kind: "run", run: run({ phase: "over", results }) });
    expect([text(".cwx-alone:not([hidden])"), text(".cwx-over__head strong")]).toEqual(["", "hall.over.won"]);
    // The picture has the names and the points. In words they are there as well.
    for (const part of ["hall.over.won. ", "1. ADA", "2. BOB", '"points":900']) expect(text(".cwx-over__said")).toContain(part);
    const after = (more: object): void => get({ kind: "run", run: run({ phase: "over", results, after: { again: [], gone: [], more: [], startsInMs: null, ...more } }) });
    after({});
    press("again");
    expect(sent.at(-1)).toMatchObject({ op: "again", on: true });
    after({ again: ["ADA"] });
    expect([text('[data-id="again"]'), text(".cwx-over__head strong")], "and nothing else changes").toEqual(["hall.gather", "hall.over.won"]);
    press("again");
    expect(sent.at(-1)).toMatchObject({ op: "again", on: false });
    host.cue.mockClear();
    after({ again: ["BOB"] });
    expect([text('[data-id="again"]'), host.cue.mock.calls]).toEqual(['hall.over.againWith {"n":1}', [["step"]]]);
    after({ again: ["ADA", "BOB"], startsInMs: 1900 });
    expect(text('[data-id="again"]')).toBe('hall.over.starts {"n":2}');
    after({ again: ["ADA"], waitsMs: 14_100 });
    expect(text('[data-id="again"]'), "nobody has answered yet, and it is seen that this has an end").toBe("hall.gather15");
    after({ again: ["ADA"], gone: ["BOB"] });
    expect(text('[data-id="again"]')).toBe("hall.over.looks");
    after({ gone: ["BOB"] });
    expect(text('[data-id="again"]'), "nobody is there any more to go again with").toBe('hall.over.ask {"name":"BOB"}');
    after({ more: [{ address: "DI", name: "Di" }], again: ["ADA"], startsInMs: 5000 });
    expect(text(".cwx-joined"), "somebody new has come for the next one").toBe('hall.here.came {"name":"Di"}');
    press("choose");
    expect(sent.at(-1)).toMatchObject({ op: "choose" });
    get({ kind: "run", run: null });
    goTo("chamber");
    ui.frame(0);
    await vi.waitFor(() => expect(document.querySelector<HTMLElement>(".cwx-over")!.hidden).toBe(true));
    expect(text(".cwx-alone:not([hidden])")).toBe("");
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
    expect([over.hidden, text(".cwx-alone:not([hidden])"), text(".cwx-buttons")], "the server has not said yet how it went").toEqual([false, "", ""]);
    const results = { dropped: false, record: false, trail: [1], standing: { points: 500, place: 4, of: 9 }, rows: [row("ADA", { place: 1, points: 120, steps: 1, tile: 7 })] };
    alone({ phase: "over", results });
    expect(over.dataset["how"]).toBe("landing");
    expect(text(".cwx-over .cwx-facts")).toContain('hall.yourBest {"points":"500"}');
    press("again");
    alone({ id: 2, phase: "ready" });
    expect(over.classList.contains("is-gone")).toBe(true);
    expect(text(".cwx-task"), "the bar is back at once").not.toBe("");
  });

  it("behind a banner: the lobby comes up once they have landed in it, and they go out the way they came", () => {
    const { ui, get, games, goTo, press, sent, text, host } = setup();
    const DOOR = "banner-1";
    const panel = document.querySelector<HTMLElement>(".cwx-lobby")!;
    games();
    goTo("xp-1");
    host.covered.mockReturnValue(true);
    get(lobby({ door: DOOR }));
    get({ kind: "run", run: bare({ door: DOOR }) });
    ui.frame(0);
    expect([panel.classList.contains("is-waiting"), text(".cwx-alone:not([hidden])")], "not while the way in covers it").toEqual([true, ""]);
    host.covered.mockReturnValue(false);
    ui.frame(0);
    expect([panel.hidden, panel.classList.contains("is-waiting"), panel.classList.contains("is-late")]).toEqual([false, false, true]);
    press("leave");
    expect(sent.at(-1)).toMatchObject({ op: "leave" });
    expect(host.outOf).toHaveBeenCalledWith(DOOR, null);
  });

  it("shows on the title what a run was worth that they left, and a second press is not one more step back", () => {
    const { ui, get, games, goTo, press, sent, text } = setup();
    games();
    goTo("xp-1");
    const board = (points: number): Record<string, unknown> => ({ kind: "boards", game: "color-call", boards: { alone: [{ name: "Ada", points, me: true }, { name: "Bob", points: 90, me: false }].sort((a, b) => b.points - a.points), daily: [], together: [], yesterday: null } });
    const leaves = (points: number): string[] => {
      get({ kind: "run", run: run({ mode: "alone", beat: { own: 10, top: 90 }, players: [{ address: "ADA", name: "Ada", me: true, out: false, points, gained: 0 }] }) });
      ui.frame(0);
      const before = sent.length;
      press("leave");
      press("leave");
      expect(sent.slice(before).filter((m) => (m as { op: string }).op === "choose").length).toBe(1);
      goTo("xp-2");
      get(board(Math.max(10, points)));
      get(lobby());
      get({ kind: "run", run: bare() });
      ui.frame(0);
      return [document.querySelector(".cwx-board")!.className, text(".cwx-board > li").split("|")[0]!, String(document.querySelectorAll(".cwx-board .is-me svg").length)];
    };
    expect(leaves(8)).toEqual(["cwx-board", "1Bob90", "0"]);
    expect(leaves(95)).toEqual(["cwx-board is-fresh", "Ada95", "1"]);
  });

  it("counts rooms and moves on the layout of the day of Slide, and points everywhere else", () => {
    const of = (more: Partial<HallResultRow>, mode: HallRun["mode"] = "daily") => endingOf(run({ game: "slide", mode, phase: "over", results: { ...results, record: mode === "alone", standing: { points: 7, moves: 41, place: 1, of: 3 }, climb: { from: null, rows: [{ name: "Ada", points: 7, moves: 41, place: 1, me: true }] }, rows: [row("ADA", { points: 7, steps: 7, ...more })] } }));
    const day = of({ moves: 41 });
    expect([day.title, day.unit, day.honour, day.facts]).toEqual([7, 'hall.unit.rooms {"n":7}', 2, ["hall.over.firstToday", 'hall.moves {"n":41}']]);
    expect(day.said).toContain('hall.rooms {"n":7}');
    expect([of({}, "alone").unit, of({}, "alone").facts]).toEqual([undefined, ["hall.over.first", 'hall.stage.room {"n":8}']]);
    expect([worthText({ points: 1310 }), worthText({ points: 7, moves: 41 })]).toEqual([(1310).toLocaleString(), 'hall.rooms {"n":7} · hall.moves {"n":41}']);
    expect(howTo("slide", "daily", false).textContent).toContain("hall.how.slide.daily.3");
    expect(howTo("skid", "daily", false).textContent).toContain("hall.how.skid.daily.3");
    expect(howTo("slide", "alone", false).textContent).toContain("hall.how.slide.3");
  });

  it("leads from the results back to the lobby, also after a run alone", () => {
    const { ui, get, games, goTo, press, sent } = setup();
    games();
    goTo("xp-1");
    get({ kind: "run", run: run({ phase: "over", mode: "alone", results: { ...results, rows: [row("ADA")] } }) });
    ui.frame(0);
    press("choose");
    expect(sent.at(-1)).toMatchObject({ op: "choose" });
  });

  it("goes back out of the banner when the server sends them home, and not anywhere else", () => {
    const { ui, get, games, goTo, host } = setup();
    games();
    goTo("xp-1");
    get(lobby({ door: "banner-1" }));
    get({ kind: "run", run: bare({ door: "banner-1" }) });
    ui.frame(0);
    get({ kind: "run", run: null });
    expect(host.outOf, "only the game is over").not.toHaveBeenCalled();
    get({ kind: "lobby", lobby: null });
    expect(host.outOf).toHaveBeenCalledOnce();
    get({ kind: "run", run: run({ phase: "over", mode: "alone", results: { ...results, rows: [row("ADA")] } }) });
    get({ kind: "lobby", lobby: null });
    get({ kind: "run", run: null });
    expect(host.outOf, "they came in from somewhere else").toHaveBeenCalledOnce();
  });

  it("leaves nothing behind when the switch goes off in the middle of it", () => {
    const { ui, get, goTo, text, game } = setup();
    goTo("xp-1");
    get({ kind: "run", run: run({}, { step: "drop", cells: cells(".") }) });
    ui.frame(0);
    ui.reset();
    expect(text(".cwx-alone:not([hidden])")).toBe("");
    expect(game.setWalkHeld).toHaveBeenLastCalledWith(false);
    expect(game.setStageView).toHaveBeenLastCalledWith(null);
  });
});
