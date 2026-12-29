import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import * as rules from "../../../server/src/connected/coursesRules.js";
import type { Game } from "../game/Game.js";
import type { ServerMessage } from "../net/ws.js";
import en from "../../../packages/i18n/src/locales/en.json";
import { createCourses } from "./courses.js";
import { EXAMPLES, courseTips, wayAround, placeExample, tourSpots, tourStep, type ExampleId, type TourStep } from "./coursesPlan.js";
import { COURSE_LIMITS, PART_KINDS, choices, clock, dropAt, meets, partTiles, platformAt, surePoints, wallKeys, wallTiles, type Course, type CoursePart, type CourseRunState } from "./coursesTypes.js";

vi.mock("@nspace/i18n", () => ({
  t: (k: string, v?: object) => (v ? `${k} ${JSON.stringify(v)}` : k),
  getSharedTranslator: () => ({ subscribe: () => () => {} }),
}));

const course: Course = {
  name: "Over the gap", hint: "Mind the gap", mode: "race", win: "finish", finishBy: "all",
  minPlayers: 1, maxPlayers: 4, seconds: 60, target: 0,
  parts: [
    { id: "s", kind: "spawn", x: 0, z: 0, team: 0 },
    { id: "c", kind: "checkpoint", x: 2, z: 0, n: 1 },
    { id: "k", kind: "coin", x: 3, z: 0, points: 2, shared: false },
    { id: "w", kind: "plate", x: 0, z: 3, people: 1, hold: 0 },
    { id: "g", kind: "gate", x: 4, z: 0, needs: { by: ["w"], any: false, open: false, score: 2 } },
    { id: "f", kind: "finish", x: 6, z: 0, needs: { by: [], any: false, open: false, score: 0 } },
  ],
};
const state = (more: Partial<CourseRunState> = {}): CourseRunState => ({
  id: 1, test: false, phase: "go", elapsedMs: 0, leftMs: 60_000, on: [], score: 0, step: 0, taken: [], plates: {}, drops: {},
  done: false, riding: false, team: 0, players: [{ name: "Ada", team: 0, score: 0, step: 0, done: false, me: true }], ...more,
});

function setup() {
  document.body.innerHTML = "";
  let tool: import("../game/Game.js").CanvasPointerTool | null = null;
  const world = new THREE.Scene();
  const game = {
    getRoomId: () => "r1", getBuildMode: () => false, requestRenderFor: vi.fn(), overlayView: () => ({ scene: world }),
    isRoomHeld: () => false, isRoomChangePending: () => false, getSelfPosition: () => ({ x: 3, y: 0, z: 0 }),
    isFloorTileWalkable: (x: number, z: number) => Math.abs(x) < 10 && Math.abs(z) < 10, getPlacedAt: () => null,
    pickFloorTileAt: (x: number, z: number) => ({ x, z }),
    setCanvasPointerTool: (t: typeof tool) => (tool = t), setRunWalls: vi.fn(), getTileViewportPosition: () => null, getWorldScreenPosition: () => null, pickRayAt: () => null,
  };
  const sent: Array<Record<string, any>> = [];
  const toasts: string[] = [];
  const host = {
    parent: document.body, game: game as unknown as Game, self: () => "ADA", token: () => "",
    send: (m: object) => (sent.push(structuredClone(m) as Record<string, any>), true),
    toast: (s: string) => void toasts.push(s), join: vi.fn(), follow: vi.fn(), opened: vi.fn(), closed: vi.fn(),
    ownRooms: () => [{ id: "r1", name: "Here" }, { id: "mine", name: "My place" }], openRooms: vi.fn(),
  };
  const ui = createCourses(host);
  const get = (m: Record<string, unknown>): void => ui.receive({ type: "courses", roomId: "r1", ...m } as ServerMessage);
  const press = (id: string): void => {
    const b = document.querySelector<HTMLButtonElement>(`[data-id="${id}"]`);
    if (!b) throw new Error(`no button ${id}`);
    b.click();
  };
  const tap = (x: number, z: number): void => {
    const e = { clientX: x, clientY: z, pointerType: "mouse" } as PointerEvent;
    tool!.pointerDown(e);
    tool!.pointerUp(e, false);
  };
  const room = (more: object = {}): void =>
    get({ kind: "room", canEdit: false, mine: false, course, version: 1, by: "Bob", best: [], plays: 0, ...more } satisfies Record<string, unknown>);
  return { ui, host, game, sent, toasts, world, get, press, tap, room, tool: () => tool, ops: () => sent.map((m) => m.op) };
}

const $ = (s: string): HTMLElement => document.querySelector<HTMLElement>(s)!;

describe("experiences", () => {
  let now = 1000;
  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });

  it("agrees with the server on the rules it shows", () => {
    expect(COURSE_LIMITS).toEqual(rules.COURSE_LIMITS);
    const p = { id: "p", kind: "platform", x: 0, z: 0, dx: 0, dz: -5, speed: 3, wait: 2 } as const;
    for (let ms = 0; ms < 20_000; ms += 137) {
      const { docked, t } = rules.platformAt(p, ms);
      expect(platformAt(p, ms)).toEqual({ docked, t });
    }
    for (const any of [true, false]) for (const open of [true, false]) for (const by of [[], ["a"], ["a", "b"]]) for (const on of [[], ["b"], ["a", "b"]]) for (const score of [2, 3]) {
      const n = { by, any, open, score: 3 };
      expect(meets(n, new Set(on), score)).toBe(rules.meets(n, new Set(on), score));
    }
    for (const part of [p, { id: "w", kind: "wall", x: 3, z: 1, dx: -3, dz: 4 }] as CoursePart[]) {
      expect(partTiles(part)).toEqual(rules.partTiles(part));
      if (part.kind === "wall") expect(wallTiles(part)).toEqual(rules.wallTiles(part));
    }
    const drop = { id: "d", kind: "drop", x: 0, z: 0, after: 2, back: 3 } as const;
    expect([0, 1999, 2000, 4999, 5000].map((ms) => dropAt(drop, ms))).toEqual([0, 1999, 2000, 4999, 5000].map((ms) => rules.dropAt(drop, ms)));
    const mixed = { parts: [drop, { id: "a", kind: "random", x: 2, z: 2, dx: -2, dz: -2, show: 1 }, { id: "c", kind: "coin", x: 1, z: 1, points: 4, shared: false }, { id: "e", kind: "coin", x: 5, z: 1, points: 2, shared: false }] as CoursePart[] };
    expect([...choices(mixed).values()]).toEqual([...rules.choices(mixed).values()]);
    expect([surePoints(mixed), rules.surePoints(mixed)]).toEqual([2, 2]);
    expect([clock(65_000), clock(64_001), clock(1_250, true)]).toEqual(["1:05", "1:05", "0:01.2"]);
  });

  it("has a text for everything it says", () => {
    const keys = new Set(Object.keys(en));
    const src = ["courses.ts", "coursesEditor.ts", "coursesDom.ts", "coursesScene.ts", "coursesPlan.ts"].map((f) => readFileSync(join(__dirname, f), "utf8")).join("\n");
    for (const [, key] of src.matchAll(/"(courses\.[A-Za-z.]+)"/g)) if (!key!.endsWith(".js") && !key!.endsWith(".css") && !key!.endsWith(".ts")) expect(keys, key).toContain(key);
    const server = readFileSync(join(__dirname, "../../../server/src/connected/courses.ts"), "utf8");
    const notes = /CourseNote =([^;]+);/.exec(server)![1]!.match(/"\w+"/g)!.map((n) => JSON.parse(n) as string);
    const codes = /CourseProblemCode =([^;]+);/.exec(readFileSync(join(__dirname, "../../../server/src/connected/coursesRules.ts"), "utf8"))![1]!.match(/"\w+"/g)!;
    for (const n of notes) expect(keys).toContain(`courses.note.${n}`);
    for (const c of codes) expect(keys).toContain(`courses.problem.${JSON.parse(c)}`);
    for (const k of PART_KINDS) {
      expect(keys).toContain(`courses.part.${k}`);
      expect(keys).toContain(`courses.about.${k}`);
      if (k !== "spawn") expect(keys).toContain(`courses.play.${k}`);
    }
    for (const c of ["wayAround", "notNeeded", "noWay", "opensNothing", "allShown"]) expect(keys).toContain(`courses.tip.${c}`);
    for (const e of Object.keys(EXAMPLES)) for (const k of [e, `${e}About`]) expect(keys).toContain(`courses.guide.${k}`);
  });

  it("lists what can be played elsewhere, and goes there", () => {
    const w = setup();
    w.ui.open();
    w.get({ kind: "list", rooms: [{ roomId: "r1", room: "Here", name: "This one", people: 3 }, { roomId: "r2", room: "There", name: "Hop", people: 0 }] });
    expect($(".cwc-info").textContent).toContain("Hop");
    expect(document.querySelector('[data-id="play-r1"]')).toBeNull();
    w.press("play-r2");
    expect(w.host.join).toHaveBeenCalledWith("r2");
  });

  it("points to where it goes on while that is out of sight", () => {
    const w = setup();
    w.room();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, right: 400, top: 0, bottom: 800, width: 400, height: 800 } as DOMRect);
    vi.spyOn($(".cwc-hud"), "getBoundingClientRect").mockReturnValue({ bottom: 100 } as DOMRect);
    let px = 40;
    w.game.getTileViewportPosition = ((x: number, z: number) => ({ x: 200 + (x - 3) * px, y: 400 + z * px })) as never;
    const way = $(".cwc-way");
    w.get({ kind: "run", run: state({ step: 1, on: ["w"], score: 2 }), course });
    w.ui.frame(now);
    expect(way.hidden).toBe(true);
    px = 80;
    w.ui.frame(now);
    expect([way.hidden, way.dataset.kind, way.style.left]).toEqual([false, "finish", "362px"]);
    w.get({ kind: "run", run: null });
    expect(way.hidden).toBe(true);
    vi.restoreAllMocks();
  });

  it("invites visitors, explains itself and joins", () => {
    const w = setup();
    w.room();
    expect($(".cwc-chip").hidden).toBe(false);
    expect(w.world.children.length).toBe(1);
    w.press("info");
    expect(w.host.opened).toHaveBeenCalledOnce();
    expect($(".cwc-info").textContent).toContain("Mind the gap");
    expect(document.querySelectorAll(".cwc-legend li").length).toBe(5);
    expect(document.querySelector('[data-id="edit"]')).toBeNull();
    w.press("join");
    expect(w.ops()).toEqual(["look", "join"]);
    w.get({ kind: "lobby", runs: 0, lobby: { names: ["Ada"], need: 2, max: 4, startsInMs: 20_000, joined: true } });
    expect($('[data-id="begin"]')).toHaveProperty("disabled", true);
    w.ui.close();
    expect(w.host.closed).toHaveBeenCalledOnce();
    w.ui.close();
    expect(w.host.closed).toHaveBeenCalledOnce();
  });

  it("shows a run: what to do, the time, why a gate is shut, and the results", () => {
    const w = setup();
    w.room();
    w.ui.open();
    w.get({ kind: "run", run: state({ phase: "ready", elapsedMs: -3000 }), course });
    expect(w.host.closed).toHaveBeenCalledOnce();
    w.ui.frame(0);
    expect($(".cwc-count-in").textContent).toBe("3");
    w.get({ kind: "run", run: state() });
    expect($(".cwc-hud__task").textContent).toContain("courses.task.checkpoint");
    now += 5000;
    w.ui.frame(0);
    expect($(".cwc-hud__time").textContent).toBe("0:55");
    expect($(".cwc-count-in").hidden).toBe(true);
    w.get({ kind: "note", note: "gate" });
    expect($(".cwc-hud__task").textContent).toContain("courses.part.plate A");
    w.get({ kind: "run", run: state({ step: 1, on: ["w"], score: 2, taken: ["k"], plates: { w: 1 }, done: false }) });
    expect($(".cwc-hud__task").textContent).toBe("courses.gateOpened");
    now += 4000;
    w.ui.frame(0);
    expect($(".cwc-hud__task").textContent).toBe("courses.task.finish");
    w.get({ kind: "run", run: state({ phase: "over", done: true, results: [{ names: ["Ada"], team: 0, place: 1, ms: 12_345, score: 2, me: true }] }) });
    expect($(".cwc-hud").textContent).toContain("0:12.3");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(w.ops().at(-1), "Escape leaves the results").toBe("leave");
    w.press("again");
    expect(w.ops().at(-1)).toBe("restart");
    w.get({ kind: "run", run: null });
    expect($(".cwc-hud").hidden).toBe(true);
    // Into another room: nothing of it stays.
    w.ui.receive({ type: "welcome", roomId: "r2" } as unknown as ServerMessage);
    expect(w.world.children.length).toBe(0);
    expect($(".cwc-chip").hidden).toBe(true);
  });

  it("shows the way to a room of one's own, and goes on building there", () => {
    const w = setup();
    w.room({ course: null });
    w.ui.open();
    expect(document.querySelector('[data-id="edit"]')).toBeNull();
    expect(document.querySelector('[data-id="room-r1"]')).toBeNull();
    w.press("room-mine");
    expect(w.host.join).toHaveBeenCalledWith("mine");
    w.game.getRoomId = () => "mine";
    w.ui.receive({ type: "welcome", roomId: "mine" } as unknown as ServerMessage);
    w.room({ roomId: "mine", canEdit: true, mine: true, course: null });
    expect($(".cwc-editor").hidden).toBe(false);
  });

  const begin = (parts: CoursePart[] = [], more: Partial<Course> = {}) => {
    const w = setup();
    w.room({ canEdit: true, mine: true, course: null });
    w.ui.open();
    let rev = 0;
    const draft = (d: object = {}): void => w.get({ kind: "draft", course: { ...rules.emptyCourse(), parts, ...more }, rev, problems: [], live: false, changed: false, doorOnly: false, ...d });
    draft();
    w.ui.frame(0);
    /** The course as it was last saved. The server says back what it kept. */
    const saved = (d: object = {}): Course => {
      now += 600;
      w.ui.frame(0);
      const { op, course: c } = w.sent.at(-1) as { op: string; course: Course };
      expect(op).toBe("save");
      expect(rules.normalizeCourse(c)).toEqual(c);
      rev += 1;
      draft({ course: c, problems: rules.courseProblems(c, (x) => x < 10, () => true), ...d });
      return c;
    };
    return { ...w, draft, saved };
  };

  it("builds by tapping the floor, and connects what belongs together", () => {
    const w = begin();
    w.press("empty");
    w.press("kind-spawn");
    w.tap(1, 1);
    w.tap(1, 1);
    expect($(".cwc-note").textContent).toBe("courses.edit.partThere");
    w.tap(12, 1);
    expect($(".cwc-note").textContent).toBe("courses.edit.noFloor");
    w.press("done");
    // Two taps for a line, and two far corners for a room.
    w.press("kind-wall");
    w.tap(3, 0);
    w.tap(4, 6);
    w.tap(6, 3);
    w.tap(9, 7);
    w.press("done");
    w.press("kind-gate");
    w.tap(3, 2);
    expect($(".cwc-editor .gw__body").textContent).toContain("courses.part.gate");
    w.press("add-switch");
    // Only a gate goes into a wall. Anything else would leave a hole.
    w.tap(3, 4);
    expect($(".cwc-note").textContent).toBe("courses.edit.wallThere");
    w.tap(1, 4);
    const c = w.saved();
    const [s1, line, box, gate, sw] = c.parts;
    expect([s1!.kind, c.parts.length]).toEqual(["spawn", 5]);
    expect(line).toMatchObject({ kind: "wall", x: 3, z: 0, dx: 0, dz: 6 });
    expect(box).toMatchObject({ kind: "wall", x: 6, z: 3, dx: 3, dz: 4 });
    expect(gate).toMatchObject({ kind: "gate", needs: { by: [sw!.id] } });
    expect(wallKeys(c).has("3,2")).toBe(false);
    // The other way around: a gate takes what opens nothing yet.
    w.press("done");
    w.press("kind-plate");
    w.tap(1, 6);
    w.press(`opens-${gate!.id}`);
    expect(w.saved().parts[3]).toMatchObject({ needs: { by: [sw!.id, expect.any(String)] } });
    w.press(`opens-${gate!.id}`);
    w.press("done");
    w.press("kind-gate");
    w.tap(3, 4);
    const two = w.saved().parts;
    expect((two[6] as typeof two[number] & { needs: { by: string[] } }).needs.by).toEqual([two[5]!.id]);
    // What is taken away opens nothing any more.
    w.press("done");
    w.tap(1, 6);
    w.press("remove");
    expect((w.saved().parts[5] as typeof two[number] & { needs: { by: string[] } }).needs.by).toEqual([]);
    w.press("undo");
    expect(w.saved().parts.length).toBe(7);
  });

  it("moves, changes and removes parts, and leaves the rest of the floor for walking", () => {
    const w = begin([
      { id: "s", kind: "spawn", x: 0, z: 0, team: 0 },
      { id: "w", kind: "wall", x: 3, z: 0, dx: 0, dz: 5 },
      { id: "p", kind: "platform", x: 5, z: 1, dx: 3, dz: 0, speed: 2, wait: 2 },
    ]);
    const e = (x: number, z: number): PointerEvent => ({ clientX: x, clientY: z, pointerType: "mouse" }) as PointerEvent;
    const pull = (x: number, z: number, x2: number, z2: number): void => {
      w.tool()!.pointerDown(e(x, z));
      w.tool()!.pointerMove(e(x + 60, z));
      w.tool()!.pointerUp(e(x2, z2), false);
    };
    expect(w.tool()!.pointerDown(e(0, 9))).toBe(false);
    pull(3, 2, 4, 3);
    pull(8, 1, 8, 6);
    pull(5, 6, 12, 6);
    expect($(".cwc-note").textContent).toBe("courses.edit.badSpot");
    let c = w.saved();
    expect(c.parts.slice(1)).toMatchObject([{ x: 4, z: 1, dx: 0, dz: 5 }, { x: 5, z: 6, dx: 3 }]);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete" }));
    w.press("kind-platform");
    pull(5, 2, 9, 3);
    c = w.saved();
    expect(c.parts.map((p) => p.kind)).toEqual(["spawn", "wall", "platform"]);
    expect(c.parts[2]).toMatchObject({ x: 5, z: 2, dx: 4, dz: 0 });
  });

  it("puts a frame around parts, of which only some are there", () => {
    const coins = [1, 2, 3, 4].map((x) => ({ id: `c${x}`, kind: "coin", x, z: 2, points: 1, shared: false }) as CoursePart);
    const w = begin([{ id: "s", kind: "spawn", x: 0, z: 0, team: 0 }, ...coins]);
    w.press("kind-random");
    // Over parts that are there: the frame takes no floor.
    w.tap(4, 1);
    w.tap(1, 3);
    const saved = (): CoursePart[] => {
      now += 1000;
      w.ui.frame(now);
      return w.sent.filter((m) => m.op === "save").at(-1)!.course.parts;
    };
    expect(saved().at(-1)).toMatchObject({ kind: "random", x: 4, z: 1, dx: -3, dz: 2, show: 2 });
    expect($(".cwc-editor").textContent).toContain('courses.prop.someOf {"n":2,"of":4}');
    w.press("show1");
    w.get({ kind: "draft", rev: 9, course: { ...course, parts: saved() }, problems: [], live: false, changed: false, doorOnly: false });
    expect(saved().at(-1)).toMatchObject({ show: 3 });
    // A tap on a star in it means the star.
    w.press("done");
    w.tap(2, 2);
    expect($(".cwc-editor").textContent).toContain("courses.about.coin");
    // The run already has what was chosen, and shows a tile that falls.
    const drop = { id: "d", kind: "drop", x: 2, z: 0, after: 1, back: 5 } as CoursePart;
    w.get({ kind: "run", run: state({ elapsedMs: 2500, drops: { d: 1000 } }), course: { ...course, parts: [...course.parts.filter((p) => p.id !== "c"), drop] } });
    w.ui.frame(now);
    const tile = w.world.children[0]!.children.find((g) => g.position.x === 2 && g.position.z === 0 && g.children.some((c) => c instanceof THREE.Group))!;
    expect(tile.children.find((c) => c instanceof THREE.Group)!.position.y).toBeLessThan(-1);
  });

  it("asks for what is missing and for a name, then publishes and says how it goes on", () => {
    const w = begin();
    w.press("tab-parts");
    w.press("kind-spawn");
    w.tap(1, 1);
    w.press("done");
    w.press("test");
    expect(w.ops().at(-1)).toBe("save");
    const first = (w.sent.at(-1) as { course: Course }).course;
    w.draft({ course: first, rev: 1, problems: rules.courseProblems(first, () => true, () => true) });
    expect(w.ops()).not.toContain("test");
    expect($(".cwc-editor .gw__body").textContent).toContain("courses.problem.noFinish");
    w.press("problem-0");
    w.tap(4, 1);
    const c = w.saved();
    w.press("publish");
    w.press("publish-now");
    expect($(".cwc-note").textContent).toBe("courses.publish.nameFirst");
    const name = $("input.cwc-input") as HTMLInputElement;
    expect(document.activeElement).toBe(name);
    name.value = "Hop";
    name.dispatchEvent(new Event("input"));
    w.press("publish-now");
    expect(w.sent.at(-1)).toMatchObject({ op: "save", course: { name: "Hop" } });
    w.draft({ course: { ...c, name: "Hop" }, rev: 9 });
    expect(w.sent.at(-1)).toMatchObject({ op: "publish", rev: 9 });
    w.draft({ course: { ...c, name: "Hop" }, rev: 9, live: true });
    expect($(".cwc-editor .gw__body").textContent).toContain("courses.publish.done");
    w.press("offline");
    w.press("offline");
    expect(w.ops().at(-1)).toBe("unpublish");

    // Messages go away again.
    now += 5000;
    w.ui.frame(now);
    expect($(".cwc-note").hidden).toBe(true);

    // The editor makes way for the test and comes back after it.
    w.press("test");
    expect(w.ops().at(-1)).toBe("test");
    w.get({ kind: "run", run: state({ test: true }), course });
    expect($(".cwc-editor").hidden).toBe(true);
    expect(w.tool()).toBeNull();
    w.get({ kind: "run", run: null });
    expect($(".cwc-editor").hidden).toBe(false);
    w.ui.dispose();
    expect([document.body.children.length, w.world.children.length]).toEqual([0, 0]);
  });

  it("leads through a first game step by step, wherever things are put", () => {
    const w = begin();
    w.press("tour");
    const says = (key: string): void => expect($(".cwc-coach").textContent).toContain(key);
    const glows = (): string | undefined => document.querySelector<HTMLElement>(".cwc-glow")?.dataset.id;
    const put = (kind: string, ...taps: Array<[number, number]>): void => {
      expect(glows()).toBe(`kind-${kind}`);
      w.press(`kind-${kind}`);
      for (const [x, z] of taps) w.tap(x, z);
    };
    says("courses.tour.start");
    put("spawn", [0, 0]);
    says("courses.tour.finish");
    put("finish", [6, 0]);
    says("courses.tour.wall");
    // Only what is asked for can be taken.
    expect($('[data-id="kind-gate"]')).toHaveProperty("disabled", true);
    // A line does not close it off: it is not built, and the tour says why.
    put("wall", [4, -2], [4, 2]);
    says("courses.tour.wall.miss");
    // Next to the arrow is good enough.
    w.tap(4, -3);
    says("courses.tour.wall.place2");
    w.tap(9, 2);
    says("courses.tour.gate");
    expect(w.saved().parts.at(-1)).toMatchObject({ kind: "wall", x: 4, z: -2, dx: 4, dz: 4 });
    // Straight onto the floor works too: the tour knows what it asked for.
    w.tap(6, 5);
    says("courses.tour.gate.miss");
    w.tap(3, 0);
    says("courses.tour.switch");
    expect(w.saved().parts.at(-1)).toMatchObject({ kind: "gate", x: 4, z: 0 });
    w.press("kind-switch");
    w.tap(7, 1);
    says("courses.tour.switch.miss");
    w.press("done");
    put("switch", [0, 3]);
    says("courses.tour.test");
    expect(glows()).toBe("test");
    const c = w.saved();
    w.get({ kind: "run", run: state({ test: true }), course: { ...course, parts: c.parts } });
    w.get({ kind: "run", run: null });
    says("courses.tour.test");
    w.get({ kind: "run", run: state({ test: true, done: true }), course: { ...course, parts: c.parts } });
    w.get({ kind: "run", run: null });
    says("courses.tour.publish");
    w.draft({ course: c, live: true });
    says("courses.tour.done");
    w.press("tour-end");
    expect($(".cwc-coach").hidden).toBe(true);
  });
});

describe("help with the plan", () => {
  const free = ({ x, z }: { x: number; z: number }): boolean => Math.abs(x) <= 15 && Math.abs(z) <= 15;
  const plan = (parts: CoursePart[], more: Partial<Course> = {}): Course => ({ ...rules.emptyCourse(), name: "x", parts, ...more });

  it("sees what players walk around, never reach, or press for nothing", () => {
    const needs = (...by: string[]) => ({ by, any: false, open: false, score: 0 });
    const parts: CoursePart[] = [
      { id: "s", kind: "spawn", x: 0, z: 0, team: 0 },
      { id: "g", kind: "gate", x: 4, z: 0, needs: needs("k") },
      { id: "k", kind: "switch", x: 0, z: 4, flip: false },
      { id: "f", kind: "finish", x: 8, z: 0, needs: needs() },
    ];
    expect(courseTips(plan(parts), free)).toEqual([{ code: "wayAround", part: "g" }]);
    const wall: CoursePart = { id: "w", kind: "wall", x: 4, z: -15, dx: 0, dz: 30 };
    expect(courseTips(plan([...parts, wall]), free)).toEqual([]);
    const round = wayAround(plan(parts), free, parts[1]!);
    expect([round[0], round.at(-1), round.length]).toEqual([{ x: 3, z: 0 }, { x: 5, z: 0 }, 5]);
    expect(wayAround(plan([...parts, wall]), free, parts[1]!)).toEqual([]);
    // In a wall that nobody has to pass.
    const aside: CoursePart = { id: "a", kind: "wall", x: -8, z: -8, dx: 4, dz: 4 };
    expect(courseTips(plan([...parts, wall, aside, { id: "h", kind: "gate", x: -4, z: -6, needs: needs("k") }]), free)).toEqual([{ code: "notNeeded", part: "h" }]);
    // The switch is behind its own gate.
    const behind = parts.map((p) => (p.id === "k" ? { ...p, x: 6 } : p));
    expect(courseTips(plan([...behind, wall]), free)).toEqual([{ code: "noWay", part: "k" }, { code: "noWay", part: "f" }]);
    // A platform carries players over the wall, so the gate is not needed any more.
    expect(courseTips(plan([...behind, wall, { id: "t", kind: "timer", x: 7, z: 7, on: 1, off: 1 }, { id: "p", kind: "platform", x: 2, z: 2, dx: 4, dz: 0, speed: 1, wait: 1 }]), free))
      .toEqual([{ code: "opensNothing", part: "t" }, { code: "notNeeded", part: "g" }]);
  });

  it("looks at every way that a random area can turn out", () => {
    // Two rooms with one wall of three pieces between them.
    const wall = (id: string, z: number): CoursePart => ({ id, kind: "wall", x: 4, z, dx: 0, dz: 0 });
    const plan = (show: number): Course => ({
      ...course,
      parts: [
        { id: "box", kind: "wall", x: 0, z: 0, dx: 8, dz: 4 }, { id: "s", kind: "spawn", x: 1, z: 1, team: 0 },
        { id: "f", kind: "finish", x: 7, z: 3, needs: { by: [], any: false, open: false, score: 0 } },
        wall("1", 1), wall("2", 2), wall("3", 3), { id: "r", kind: "random", x: 4, z: 1, dx: 0, dz: 2, show },
      ],
    });
    const free = (t: { x: number; z: number }): boolean => Math.abs(t.x) < 20 && Math.abs(t.z) < 20;
    expect(courseTips(plan(2), free), "always one way through").toEqual([]);
    expect(courseTips(plan(3), free)).toEqual([{ code: "noWay", part: "f" }, { code: "allShown", part: "r" }]);
  });

  it("has examples that can be played as they are", () => {
    for (const id of Object.keys(EXAMPLES) as ExampleId[]) {
      const got = placeExample(id, { x: 3, z: 3 }, free)!;
      const c = { ...rules.emptyCourse(), ...got.rules, name: "x", parts: got.parts };
      expect(rules.normalizeCourse(c), id).toEqual(c);
      expect(rules.courseProblems(c, (x, z) => free({ x, z }), () => true), id).toEqual([]);
      expect(courseTips(c, free), id).toEqual([]);
      expect(placeExample(id, { x: 3, z: 3 }, (t) => free(t) && t.x % 5 !== 0)).toBeNull();
    }
  });

  it("the tour points at spots that lead to a game that works", () => {
    for (const me of [{ x: 0, z: 0 }, { x: 14, z: -14 }, { x: -9, z: 15 }]) {
      const c = plan([]);
      const steps: TourStep[] = [];
      for (let step = tourStep(c, free, { tested: false, live: false }); step && step !== "test"; step = tourStep(c, free, { tested: false, live: false })) {
        steps.push(step);
        expect(steps.length).toBeLessThan(9);
        const [a, b] = tourSpots(step, c, free, me)!;
        const at = { id: step, x: a!.x, z: a!.z };
        c.parts.push(
          step === "start" ? { ...at, kind: "spawn", team: 0 }
          : step === "finish" ? { ...at, kind: "finish", needs: { by: [], any: false, open: false, score: 0 } }
          : step === "wall" ? { ...at, kind: "wall", dx: b!.x - a!.x, dz: b!.z - a!.z }
          : step === "gate" ? { ...at, kind: "gate", needs: { by: ["switch"], any: false, open: false, score: 0 } }
          : { ...at, kind: "switch", flip: false }
        );
      }
      expect(steps).toEqual(["start", "finish", "wall", "gate", "switch"]);
      // Under the bar at the top nobody can tap, so it takes the other two corners.
      const end = { x: 0, z: 0 };
      const low = tourSpots("wall", plan([{ id: "f", kind: "finish", ...end, needs: { by: [], any: false, open: false, score: 0 } }]), free, me, (t) => t.x + t.z > -2)!;
      expect(low).toEqual([{ x: -2, z: 2 }, { x: 2, z: -2 }]);
      expect(courseTips(c, free)).toEqual([]);
      expect(rules.courseProblems(c, (x, z) => free({ x, z }), () => true)).toEqual([]);
    }
  });
});
