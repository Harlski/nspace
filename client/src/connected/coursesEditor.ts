/**
 * Building an experience, in a window beside the room. Its head says what it is, its tabs have the parts,
 * the rules, publishing and help, or it shows whatever the chosen part can do. The rest of the screen is
 * the room: choose a part, tap the floor. What opens what is said in names and drawn as lines, never as
 * wiring.
 */
import { t } from "@nspace/i18n";
import type { CanvasPointerTool, Game } from "../game/Game.js";
import { gameWindow, type GameWindow } from "../ui/window.js";
import { button, el, icon, redraw, type Child } from "./coursesDom.js";
import { EXAMPLES, TOUR, courseTips, placeExample, tourSpots, tourStep, wayAround, type ExampleId, type Tip, type TourStep } from "./coursesPlan.js";
import type { CourseScene } from "./coursesScene.js";
import {
  COURSE_LIMITS, PART_GROUPS, TEAM_COLORS, choices, clock, isKey, isLock, keyMark, partTiles, surePoints, tileKey, wallKeys, wallTiles,
  type Course, type CoursePart, type CoursePartKind, type CourseProblem, type CoursesMessage, type KeyPart, type LockPart, type Needs, type Tile,
} from "./coursesTypes.js";

/** `plain`: nothing but a line, so the room is in sight. */
type View = "guide" | "parts" | "rules" | "publish" | "plain";
type Draft = Extract<CoursesMessage, { kind: "draft" }>;

export type EditorHost = {
  parent: HTMLElement;
  game: Game;
  scene: CourseScene;
  send(msg: object): boolean;
  close(): void;
  share(): void;
  /** Whether anybody may come into this room. */
  isPublic(): boolean;
  /** Blocks that are still missing before the room can be opened to everybody. */
  publicNeeds(): { n: number; need: number } | null;
  /** Closes the editor and goes to where the room is made public. */
  roomSettings?: (() => void) | undefined;
  /** Closes the editor and plays it like a visitor. */
  play(): void;
};

const SAVE_MS = 500;
const RETRY_MS = 3000;
const TAP_PX = 12;
const NOTE_MS = 4000;
const UNDO_STEPS = 40;
/** These are placed several at a time. The others are set up right after. */
const MANY: readonly CoursePartKind[] = ["coin", "checkpoint", "spawn", "wall", "drop"];
/** These have two ends. */
const LONG: readonly CoursePartKind[] = ["wall", "platform", "random"];
/** These stand on the floor without taking it, so they go anywhere. */
const LOOSE: readonly CoursePartKind[] = ["wall", "random"];
/** What does not matter while trying it out alone. */
const LATER: readonly CourseProblem["code"][] = ["noName", "tooManyPeople", "fewTeams"];
const FOR_STEP: Partial<Record<TourStep, CoursePartKind>> = { start: "spawn", finish: "finish", wall: "wall", gate: "gate", switch: "switch" };

export class CourseEditor {
  private readonly win: GameWindow;
  readonly root: HTMLElement;
  private readonly undoBox = el("span", "cwc-undo");
  private readonly coach = el("div", "cwc-coach");
  /** What just went wrong or was done. Beside the window, so that it hides none of its buttons. */
  private readonly note = el("div", "cwc-note");
  private noteUntil = 0;
  private readonly tabs = el("div", "gw__tabs");
  private readonly body: HTMLElement;
  private readonly buttons = el("div", "cwc-buttons");
  private course: Course | null = null;
  private rev = 0;
  private problems: CourseProblem[] = [];
  private live = false;
  private changed = false;
  private doorOnly = false;
  private view: View = "parts";
  private armed: CoursePartKind | null = null;
  /** The gate or finish that the part in hand will open. */
  private opens: string | null = null;
  private placed = 0;
  private selected: string | null = null;
  /** First end of a wall, platform or area that still needs its other end. */
  private from: Tile | null = null;
  private press: { x: number; y: number; tile: Tile; part: CoursePart | null; moved: boolean } | null = null;
  private undo: string[] = [];
  private typed = false;
  private dirty = false;
  private savingSince = 0;
  private changedAt = 0;
  private conflict = false;
  private after: "publish" | "test" | null = null;
  private confirming = false;
  private open = false;
  /** The guided tour: shows the next step until everything has been done once. */
  private touring = false;
  private tested = false;
  /** The step that shows a spot on the floor, and what it was worked out for. */
  private points: TourStep | null = null;
  private spotsFor = "";
  private spots: Tile[] | null = null;
  /** What was just tried did not get the tour any further. */
  private missed = false;
  /** The part that the tour asks for. */
  private wanted: CoursePartKind | null = null;
  /** The button that the tour asks for. */
  private glows = "";
  private tipsOf: { course: Course; tips: Tip[] } | null = null;

  constructor(private readonly o: EditorHost) {
    this.win = gameWindow({ parent: o.parent, id: "courses-editor", className: "cwc-editor cwc-win", dock: true, onClose: () => o.close(), onBack: () => this.stepBack() });
    const { root, panel, head, body, foot } = this.win;
    this.root = root;
    this.body = body;
    this.coach.hidden = this.note.hidden = true;
    this.coach.setAttribute("role", "status");
    this.note.setAttribute("role", "status");
    head.close.before(this.undoBox);
    panel.insertBefore(this.coach, body);
    panel.insertBefore(this.tabs, body);
    foot.append(this.buttons);
    root.prepend(this.note);
  }

  get isOpen(): boolean {
    return this.open;
  }
  /** What stands in the room while it is being built. */
  get draft(): Course | null {
    return this.course;
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.root.hidden = false;
    this.confirming = false;
    if (this.course && !this.course.parts.length && !this.touring) this.view = "guide";
    window.addEventListener("keydown", this.onKey, true);
    if (this.course) this.o.scene.setCourse(this.course, true);
    this.o.send({ type: "courses", op: "edit" });
    this.render();
  }

  dispose(): void {
    this.hide();
    this.win.pages.destroy();
    this.root.remove();
  }

  /** From a part back to all of them. */
  private stepBack(): boolean {
    if (!this.armed && !this.selected) return false;
    this.arm(null);
    this.select(null);
    this.render();
    return true;
  }

  hide(): void {
    if (!this.open) return;
    if (this.dirty) this.save();
    this.open = false;
    this.arm(null);
    this.select(null);
    this.o.scene.point(null);
    this.spotsFor = "";
    this.after = null;
    this.press = null;
    this.root.hidden = this.note.hidden = true;
    window.removeEventListener("keydown", this.onKey, true);
    // Build mode has taken over the pointer by then.
    if (!this.o.game.getBuildMode()) this.o.game.setCanvasPointerTool(null);
  }

  say(text: string): void {
    this.note.textContent = text;
    this.note.hidden = false;
    this.noteUntil = performance.now() + NOTE_MS;
  }

  /** Another room, or not allowed any more. */
  forget(): void {
    this.hide();
    this.course = null;
    this.rev = 0;
    this.undo = [];
    this.dirty = this.conflict = this.touring = this.tested = false;
    this.view = "parts";
    this.savingSince = 0;
  }

  /** Somebody got through while trying it out. */
  passed(): void {
    this.tested = true;
  }

  /** The connection came back: say again what may have got lost. */
  reconnected(): void {
    if (!this.open) return;
    if (this.savingSince) this.dirty = true;
    this.savingSince = 0;
    // What is there now, and then what we have on top of it.
    this.changedAt = performance.now();
    this.o.send({ type: "courses", op: "edit" });
  }

  saveRefused(): void {
    this.conflict = true;
  }

  receive(m: Draft): void {
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
    const first = !this.course;
    this.savingSince = 0;
    this.rev = m.rev;
    this.problems = m.problems;
    this.live = m.live;
    this.changed = m.changed;
    this.doorOnly = m.doorOnly;
    if (!this.course || this.conflict || (!this.dirty && !(typing && this.root.contains(document.activeElement)))) {
      if (this.conflict) this.dirty = false;
      this.conflict = false;
      if (JSON.stringify(this.course) !== JSON.stringify(m.course)) {
        this.course = m.course;
        if (this.open) this.o.scene.setCourse(m.course, true);
        if (!m.course.parts.some((p) => p.id === this.selected)) this.select(null);
      }
    }
    if (first) this.view = this.course!.parts.length ? "parts" : "guide";
    if (this.after && !this.dirty) {
      const op = this.after;
      this.after = null;
      this.now(op);
    }
    if (this.open) this.render(typing);
  }

  frame(now: number): void {
    if (!this.open) return;
    if (!this.note.hidden && now > this.noteUntil) this.note.hidden = true;
    // Build mode sets its own pointer when it ends, so this has to be said again.
    this.o.game.setCanvasPointerTool(this.tool);
    if (this.savingSince && now - this.savingSince > RETRY_MS) this.reconnected();
    if (this.dirty && !this.savingSince && now - this.changedAt > SAVE_MS) this.save();
  }

  /* ---------------- changes ---------------- */

  private save(): void {
    this.changedAt = performance.now();
    if (!this.course || !this.o.send({ type: "courses", op: "save", rev: this.rev, course: this.course })) return;
    this.dirty = false;
    this.savingSince = performance.now();
  }

  private change(fn: (c: Course) => void, o: { quiet?: boolean } = {}): void {
    if (!this.course) return;
    const before = JSON.stringify(this.course);
    const next = structuredClone(this.course);
    fn(next);
    if (JSON.stringify(next) === before) return;
    // One step back for a whole name, not one per letter.
    if (!o.quiet || !this.typed) this.undo.push(before);
    this.typed = !!o.quiet;
    if (this.undo.length > UNDO_STEPS) this.undo.shift();
    this.apply(next, o.quiet);
  }

  private apply(next: Course, quiet = false): void {
    const parts = JSON.stringify(this.course?.parts) !== JSON.stringify(next.parts);
    this.course = next;
    this.dirty = true;
    this.changedAt = performance.now();
    if (parts) this.o.scene.setCourse(next, true);
    this.o.game.requestRenderFor(300);
    this.render(quiet);
  }

  private back(): void {
    const last = this.undo.pop();
    this.typed = false;
    if (!last) return;
    const course = JSON.parse(last) as Course;
    if (!course.parts.some((p) => p.id === this.selected)) this.selected = null;
    this.from = null;
    this.o.scene.aim(null);
    this.apply(course);
  }

  /** Save first if need be, then do it. */
  private then(op: "publish" | "test"): void {
    this.after = op;
    if (this.dirty) this.save();
    else if (!this.savingSince) {
      this.after = null;
      this.now(op);
    }
  }

  private now(op: "publish" | "test"): void {
    const missing = this.problems.some((p) => op === "publish" || !LATER.includes(p.code));
    if (missing) return this.go("publish");
    this.o.send({ type: "courses", op, rev: this.rev });
  }

  private setPart(id: string, change: Partial<CoursePart>): void {
    this.change((c) => {
      const p = c.parts.find((q) => q.id === id);
      if (p) Object.assign(p, change);
    });
  }

  private remove(id: string): void {
    this.selected = null;
    this.change((c) => {
      c.parts = c.parts.filter((p) => p.id !== id);
      for (const p of c.parts) if (isLock(p)) p.needs.by = p.needs.by.filter((k) => k !== id);
    });
  }

  private arm(kind: CoursePartKind | null, opens: string | null = null): void {
    this.armed = kind;
    this.opens = opens;
    this.placed = 0;
    this.from = null;
    this.missed = false;
    this.o.scene.aim(null);
    this.o.game.requestRenderFor(100);
  }

  private take(kind: CoursePartKind, opens: string | null = null): void {
    this.view = "parts";
    this.select(null);
    this.arm(kind, opens);
    this.render();
  }

  private select(id: string | null): void {
    this.selected = id;
    this.o.scene.select(id);
    this.o.game.requestRenderFor(100);
  }

  private go(view: View): void {
    this.view = view;
    this.arm(null);
    this.select(null);
    this.confirming = false;
    this.render();
    this.win.pages.first();
  }

  private tour(on: boolean): void {
    this.touring = on;
    // What was there before the tour does not count as tried out.
    if (on) this.tested = false;
    this.go(this.course?.parts.length || on ? "parts" : "guide");
  }

  private example(id: ExampleId): void {
    const e = EXAMPLES[id];
    const me = this.me();
    const got = me && placeExample(id, me, this.floor);
    if (!got) return this.say(t("courses.guide.noRoom", { w: e.w, d: e.d }));
    this.change((c) => Object.assign(c, got.rules, { parts: got.parts, hint: c.hint || (id === "together" ? t("courses.guide.togetherHint") : "") }));
    this.go("plain");
  }

  /* ---------------- on the floor ---------------- */

  private me(): Tile | null {
    const p = this.o.game.getSelfPosition();
    return p && { x: Math.round(p.x), z: Math.round(p.z) };
  }

  /** Dice do not count: they roll away again. */
  private built(tile: Tile): boolean {
    const there = this.o.game.getPlacedAt(tile.x, tile.z, 0);
    return !!there && !there.die;
  }

  /** Floor to stand on, with nothing built there. */
  private readonly floor = (tile: Tile): boolean => this.o.game.isFloorTileWalkable(tile.x, tile.z) && !this.built(tile);

  /** Why a part cannot go here, or null when it can. */
  private refusal(tile: Tile, kind: CoursePartKind, except: string | null = null): string | null {
    if (!this.o.game.isFloorTileWalkable(tile.x, tile.z)) return "courses.edit.noFloor";
    if (this.built(tile)) return "courses.edit.blockThere";
    // Anything but a gate would leave a hole in it.
    if (kind !== "gate" && wallKeys(this.course!).has(tileKey(tile))) return "courses.edit.wallThere";
    return this.course!.parts.some((p) => p.id !== except && partTiles(p).some((q) => same(q, tile))) ? "courses.edit.partThere" : null;
  }

  /** What stands on a tile. Walls and then areas come last, because other parts stand in them. */
  private at(tile: Tile): CoursePart | null {
    const { parts } = this.course!;
    return (
      parts.find((p) => partTiles(p).some((q) => same(q, tile))) ??
      LOOSE.map((kind) => parts.find((p) => p.kind === kind && (p.kind === "wall" || p.kind === "random") && wallTiles(p).some((q) => same(q, tile)))).find((p) => p) ??
      null
    );
  }

  private under(e: PointerEvent, tile: Tile): CoursePart | null {
    const ray = this.o.game.pickRayAt(e.clientX, e.clientY);
    const id = ray && this.o.scene.hit(ray);
    return this.course!.parts.find((p) => p.id === id) ?? this.at(tile);
  }

  /** The other end of what has two: straight ahead of its first one, or for a wall the corner of a room. An area is any rectangle. */
  private farEnd(kind: CoursePartKind, from: Tile, to: Tile): Tile {
    const max = kind === "platform" ? COURSE_LIMITS.platformLength : COURSE_LIMITS.wallLength;
    const cap = (n: number): number => Math.max(-max, Math.min(max, n));
    const [dx, dz] = [cap(to.x - from.x), cap(to.z - from.z)];
    if (kind === "random" || (kind === "wall" && Math.min(Math.abs(dx), Math.abs(dz)) >= 2)) return { x: from.x + dx, z: from.z + dz };
    return Math.abs(dx) >= Math.abs(dz) ? { x: from.x + dx, z: from.z } : { x: from.x, z: from.z + dz };
  }

  private newPart(kind: CoursePartKind, at: Tile, far: Tile): CoursePart {
    const parts = this.course!.parts;
    const base = { id: newId(parts), x: at.x, z: at.z };
    const none: Needs = { by: [], any: false, open: false, score: 0 };
    switch (kind) {
      case "spawn": {
        const teams = parts.filter((p) => p.kind === "spawn").length;
        return { ...base, kind, team: this.course!.mode === "teams" ? (teams % 2) + 1 : 0 };
      }
      case "checkpoint": return { ...base, kind, n: Math.max(0, ...parts.map((p) => (p.kind === "checkpoint" ? p.n : 0))) + 1 };
      case "finish": return { ...base, kind, needs: none };
      case "coin": return { ...base, kind, points: 1, shared: false };
      case "plate": return { ...base, kind, people: 1, hold: 1 };
      case "switch": return { ...base, kind, flip: false };
      case "timer": return { ...base, kind, on: 4, off: 3 };
      case "gate": {
        // The last thing that opens nothing yet was most likely meant for this one.
        const used = new Set(parts.filter(isLock).flatMap((p) => p.needs.by));
        const key = parts.filter(isKey).filter((p) => !used.has(p.id)).at(-1);
        return { ...base, kind, needs: { ...none, by: key ? [key.id] : [] } };
      }
      case "wall": return { ...base, kind, dx: far.x - at.x, dz: far.z - at.z };
      case "platform": return { ...base, kind, dx: far.x - at.x, dz: far.z - at.z, speed: 2, wait: 2 };
      case "drop": return { ...base, kind, after: 1, back: 5 };
      case "random": {
        const area = { ...base, kind, dx: far.x - at.x, dz: far.z - at.z, show: 0 };
        const inside = choices({ parts: [...parts, area] }).get(area)!.length;
        // Half of what is there already, or a few of what may still come.
        return { ...area, show: inside ? Math.ceil(inside / 2) : 3 };
      }
      case "counter": return { ...base, kind, show: this.course!.win === "score" ? "score" : "time" };
    }
  }

  /** Put it there. A plate, switch or timer goes with the gate that asked for it, or the first one that nothing opens. */
  private static add(c: Course, part: CoursePart, opens: string | null): void {
    c.parts.push(part);
    if (!isKey(part)) return;
    const lock = c.parts.find((p): p is LockPart => (opens ? p.id === opens : p.kind === "gate" && !p.needs.by.length && !p.needs.score) && isLock(p));
    lock?.needs.by.push(part.id);
  }

  /** Would the tour still ask for the same thing, or have no spot for what comes next? */
  private inVain(step: TourStep, part: CoursePart): boolean {
    const next = structuredClone(this.course!);
    CourseEditor.add(next, part, this.opens);
    return tourStep(next, this.floor, { tested: false, live: false }) === step || (step === "finish" && !tourSpots("wall", next, this.floor, part));
  }

  private place(tile: Tile, pressed: Tile): void {
    const kind = this.armed!;
    const { scene } = this.o;
    const red = (): void => {
      scene.aim([tile], false);
      setTimeout(() => !this.press && scene.aim(null), 600);
    };
    const refuse = (why: string): void => {
      red();
      this.say(t(why));
    };
    // A finger is not that precise. In the tour a wall and its gate go where the arrows are.
    const step = this.spots && this.points;
    this.missed = false;
    if (step && same(tile, pressed) && (step === "wall" || step === "gate")) {
      const far = (s: Tile): number => Math.abs(s.x - tile.x) + Math.abs(s.z - tile.z);
      const [near] = [...this.spots!].sort((a, b) => far(a) - far(b));
      if (near && far(near) <= 2) tile = pressed = near;
    }
    if (this.course!.parts.length >= COURSE_LIMITS.parts) return this.say(t("courses.edit.full", { n: COURSE_LIMITS.parts }));
    const long = LONG.includes(kind);
    // Two taps, or one pull from end to end.
    const start = this.from ?? (long && !same(pressed, tile) ? pressed : tile);
    const bad = !this.from && !LOOSE.includes(kind) ? this.refusal(start, kind) : null;
    if (bad) return refuse(bad);
    if (long && !this.from && same(start, tile)) {
      this.from = tile;
      scene.aim([tile]);
      return this.render();
    }
    const far = this.farEnd(kind, start, tile);
    if (kind === "platform") {
      if (Math.abs(far.x - start.x) + Math.abs(far.z - start.z) < 2) return refuse("courses.edit.platformShort");
      const there = this.refusal(far, kind);
      if (there) return refuse(there);
    }
    const part = this.newPart(kind, start, far);
    this.from = null;
    scene.aim(null);
    if (step && this.inVain(step, part)) {
      this.missed = true;
      red();
      return this.render();
    }
    this.placed += 1;
    const { opens } = this;
    const many = MANY.includes(kind);
    // The tour goes from part to part.
    this.selected = many || this.touring ? null : part.id;
    if (!many || this.touring) this.armed = null;
    this.change((c) => CourseEditor.add(c, part, opens));
  }

  private aimAt(tile: Tile | null): void {
    const { scene, game } = this.o;
    game.requestRenderFor(100);
    if (!tile) return scene.aim(this.from && [this.from]);
    const moving = this.press?.moved ? this.press.part : null;
    if (moving) return scene.aim(movedTiles(moving, this.press!.tile, tile), this.canMove(moving, this.press!.tile, tile));
    const kind = this.armed!;
    const long = LONG.includes(kind);
    const from = this.from ?? (long && this.press?.moved ? this.press.tile : null);
    if (!from) return scene.aim([tile], LOOSE.includes(kind) || !this.refusal(tile, kind));
    const far = this.farEnd(kind, from, tile);
    const line = wallTiles({ ...from, dx: far.x - from.x, dz: far.z - from.z });
    scene.aim(line, LOOSE.includes(kind) || (line.length > 2 && !this.refusal(far, kind) && line.every((q) => !this.built(q))));
  }

  private canMove(part: CoursePart, grab: Tile, to: Tile): boolean {
    return LOOSE.includes(part.kind) || movedTiles(part, grab, to).every((q) => !this.refusal(q, part.kind, part.id));
  }

  private readonly tool: CanvasPointerTool = {
    pointerDown: (e) => {
      const tile = this.course && this.o.game.pickFloorTileAt(e.clientX, e.clientY);
      if (!tile) return false;
      const wanted = this.wanted;
      let part = this.armed ? null : this.under(e, tile);
      // During the tour a tap on the floor is meant for the part it asks for.
      if (wanted && !this.armed && !this.selected && (!part || (part.kind === "wall" && wanted === "gate"))) {
        this.take(wanted);
        part = null;
      }
      // Without a part in hand the floor is there to walk on.
      if (!this.armed && !part) return false;
      this.press = { x: e.clientX, y: e.clientY, tile, part, moved: false };
      if (this.armed) this.aimAt(tile);
      return true;
    },
    pointerMove: (e) => {
      const p = this.press;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_PX) p.moved = true;
      if (!this.armed && !p?.part) return false;
      if (p?.part && !p.moved) return true;
      this.aimAt(this.o.game.pickFloorTileAt(e.clientX, e.clientY));
      return true;
    },
    pointerUp: (e, cancelled) => {
      const p = this.press;
      if (!p) return false;
      const tile = this.o.game.pickFloorTileAt(e.clientX, e.clientY);
      this.press = null;
      if (!this.armed || e.pointerType === "touch") this.o.scene.aim(null);
      if (cancelled || !tile) return true;
      if (this.armed) this.place(tile, p.moved ? p.tile : tile);
      else if (p.part && p.moved && !same(tile, p.tile)) {
        if (!this.canMove(p.part, p.tile, tile)) this.say(t("courses.edit.badSpot"));
        else {
          this.selected = p.part.id;
          this.setPart(p.part.id, { x: p.part.x + tile.x - p.tile.x, z: p.part.z + tile.z - p.tile.z });
        }
      } else if (p.part) {
        this.view = "parts";
        this.select(p.part.id);
        this.render();
      }
      return true;
    },
    cancel: () => {
      this.press = null;
      this.o.scene.aim(null);
    },
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    if (typing) return;
    if ((e.key === "Delete" || e.key === "Backspace") && this.selected) this.remove(this.selected);
    else if (e.key.toLowerCase() === "z" && (e.ctrlKey || e.metaKey)) this.back();
    else return;
    e.preventDefault();
    e.stopPropagation();
    this.render();
  };

  /* ---------------- drawing ---------------- */

  /** What a part is called: a letter tells plates, switches and timers apart, a number the gates and finishes. */
  private name(p: CoursePart): string {
    const c = this.course!;
    const name = t(`courses.part.${p.kind}`);
    if (isKey(p)) return `${name} ${keyMark(c, p.id).letter}`;
    const like = c.parts.filter((q) => q.kind === p.kind);
    return isLock(p) && like.length > 1 ? `${name} ${like.indexOf(p) + 1}` : name;
  }

  /** What the scene writes on a gate while there are several. */
  gateName(id: string): string {
    const p = this.course?.parts.find((q) => q.id === id);
    return p && this.course!.parts.filter((q) => q.kind === "gate").length > 1 ? this.name(p) : "";
  }

  private tips(): Tip[] {
    const { course } = this;
    if (!course) return [];
    if (this.tipsOf?.course !== course) this.tipsOf = { course, tips: courseTips(course, this.floor) };
    return this.tipsOf.tips;
  }

  /** `quiet`: somebody is typing, so only what is around the field changes. */
  private render(quiet = false): void {
    const c = this.course;
    this.renderHead(c);
    this.renderCoach(c);
    this.root.classList.toggle("cwc-editor--placing", !!this.armed);
    if (quiet) return;
    this.o.scene.select(this.selected);
    const part = !this.armed && this.view === "parts" ? c?.parts.find((p) => p.id === this.selected) : undefined;
    const past = part?.kind === "gate" && this.tips().some((q) => q.code === "wayAround" && q.part === part.id);
    this.o.scene.trail(past ? wayAround(c!, this.floor, part) : []);
    redraw(this.body, ...(
      !c ? [el("p", "cw-muted", t("courses.edit.loading"))]
      : part ? this.properties(part, c)
      : this.view === "guide" ? this.guide(c)
      : this.view === "rules" ? this.rules(c)
      : this.view === "publish" ? this.publishing(c)
      : this.view === "plain" ? [el("p", "cwc-hint", t("courses.edit.plain"))]
      : this.palette(c)
    ));
    this.renderFoot(part);
    this.renderTabs(!!this.armed || !!part);
    this.pointOut(c);
    this.root.querySelector(".cwc-glow")?.classList.remove("cwc-glow");
    if (this.glows) this.root.querySelector(`[data-id="${this.glows}"]`)?.classList.add("cwc-glow");
  }

  private renderHead(c: Course | null): void {
    const status = !c ? "courses.edit.loading" : this.dirty || this.savingSince ? "courses.edit.saving" : this.live ? (this.changed ? "courses.edit.liveChanged" : "courses.edit.live") : "courses.edit.draft";
    const undo = button("undo", "cwc-undo__btn", icon("undo"), () => this.back());
    undo.disabled = !this.undo.length;
    undo.title = t("courses.edit.undo");
    undo.setAttribute("aria-label", undo.title);
    redraw(this.undoBox, undo);
    this.win.head.title.replaceChildren(el("span", "cwc-title", c?.name || t("courses.edit.title")), el("small", "cw-muted", t(status)));
  }

  private renderFoot(part?: CoursePart): void {
    const at = this.armed || part;
    const main = !this.touring && this.view !== "guide" && this.view !== "publish";
    const test = !at && button("test", `cw-btn${main ? " cw-btn--primary" : ""}`, t("courses.edit.test"), () => this.then("test"));
    if (test) test.disabled = !this.course;
    redraw(this.buttons,
      part && button("remove", "cw-btn cw-btn--danger", t("courses.edit.remove"), () => this.remove(part.id)),
      at && button("done", "cw-btn cw-btn--primary", t("courses.edit.done"), () => void this.stepBack()),
      test);
    this.buttons.hidden = !this.buttons.childElementCount;
  }

  private renderTabs(hidden: boolean): void {
    this.tabs.hidden = hidden;
    redraw(this.tabs, ...(["parts", "rules", "publish", "guide"] as const).map((id) => {
      const b = button(id === "publish" ? id : `tab-${id}`, "gw__tab", t(id === "publish" ? "courses.edit.publish" : `courses.edit.tab.${id}`), () => this.go(this.view === id && id !== "publish" ? "plain" : id));
      b.setAttribute("aria-selected", String(id === this.view));
      b.disabled = !this.course;
      return b;
    }));
  }

  private count(c: Course): HTMLElement {
    return el("p", "cw-muted cwc-count", t("courses.edit.count", { n: c.parts.length, max: COURSE_LIMITS.parts }));
  }

  /* ---------------- guide ---------------- */

  private guide(c: Course): Child[] {
    const start = button("tour", "cwc-card cwc-card--main", icon("guide"), () => this.tour(true));
    start.append(el("strong", "", t("courses.guide.tour")), el("span", "cw-muted", t("courses.guide.tourAbout")));
    const examples = (Object.keys(EXAMPLES) as ExampleId[]).map((id) => {
      const b = button(`example-${id}`, "cwc-card", icon(id === "door" ? "gate" : id === "race" ? "checkpoint" : id === "treasure" ? "coin" : "plate"), () => this.example(id));
      b.append(el("strong", "", t(`courses.guide.${id}`)), el("span", "cw-muted", t(`courses.guide.${id}About`)));
      return b;
    });
    return [
      el("p", "cwc-hint", t(c.parts.length ? "courses.guide.again" : "courses.guide.welcome")),
      el("div", "cwc-cards", start, ...(c.parts.length ? [] : examples)),
      !c.parts.length && button("empty", "cw-btn cwc-empty", t("courses.guide.empty"), () => this.go("parts")),
    ];
  }

  private renderCoach(c: Course | null): void {
    const step = c && this.touring ? tourStep(c, this.floor, { tested: this.tested, live: this.live && !this.changed }) : null;
    this.coach.hidden = !c || !this.touring;
    const kind = step ? FOR_STEP[step] : undefined;
    this.wanted = kind ?? null;
    // Shown on the button until it is pressed, and then on the floor.
    const press = !step ? "" : kind ? (this.armed === kind ? "" : this.armed || this.selected ? "done" : this.view === "parts" ? `kind-${kind}` : "tab-parts")
      : this.armed || this.selected ? "done" : step === "test" ? "test" : this.view === "publish" ? "publish-now" : "publish";
    this.glows = press;
    this.points = kind && this.armed === kind ? step : null;
    if (this.coach.hidden) return;
    if (!step) {
      return redraw(this.coach,
        el("div", "cwc-coach__text", el("strong", "", t("courses.tour.doneTitle")), el("span", "", t("courses.tour.done"))),
        button("tour-end", "cw-btn cw-btn--primary", t("courses.tour.end"), () => this.tour(false)));
    }
    const stop = button("tour-end", "cw-btn", t("courses.tour.stop"), () => this.tour(false));
    const say = kind && this.armed === kind ? `courses.tour.${step}.${this.missed ? "miss" : this.from ? "place2" : "place"}` : step === "publish" && this.view === "publish" ? "courses.tour.publish.name" : `courses.tour.${step}`;
    redraw(this.coach,
      el("div", "cwc-coach__text", el("strong", "", t("courses.tour.step", { n: TOUR.indexOf(step) + 1, of: TOUR.length })), el("span", "", t(say))), stop);
  }

  /** Arrows over the floor for the step of the tour. They stay until something was placed. */
  private pointOut(c: Course | null): void {
    const key = c && this.points ? `${this.points} ${this.from ? tileKey(this.from) : ""} ${c.parts.length}` : "";
    if (key === this.spotsFor) return;
    this.spotsFor = key;
    let spots: Tile[] | null = null;
    if (key) {
      const me = this.me() ?? { x: 0, z: 0 };
      // In sight first: not under the bar or the tray, and not off the screen.
      spots = tourSpots(this.points!, c!, this.floor, me, this.inSight) ?? tourSpots(this.points!, c!, this.floor, me);
      const { from } = this;
      if (from) spots = spots && spots.filter((s) => !same(s, from)).slice(-1);
    }
    this.spots = spots;
    this.o.scene.point(spots);
    this.o.game.requestRenderFor(300);
  }

  private readonly inSight = (tile: Tile): boolean => {
    const at = this.o.game.getTileViewportPosition(tile.x, tile.z, 0);
    return !!at && document.elementFromPoint(at.x, at.y) instanceof HTMLCanvasElement;
  };

  /* ---------------- parts ---------------- */

  private palette(c: Course): Child[] {
    const kind = this.armed;
    const groups = PART_GROUPS.map(([id, kinds]) => {
      const row = el("div", "cwc-group", ...kinds.map((k) => {
        const b = button(`kind-${k}`, "cwc-kind", icon(k), () => (this.armed === k ? this.go("parts") : this.take(k)));
        b.append(el("span", "", t(`courses.part.${k}`)));
        b.setAttribute("aria-pressed", String(k === kind));
        // One thing at a time.
        b.disabled = !!this.wanted && k !== this.wanted;
        return b;
      }));
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", t(`courses.group.${id}`));
      const name = el("span", "cwc-group__name", t(`courses.group.${id}`));
      name.dataset.pageHeading = "";
      row.prepend(name);
      return row;
    });
    const hint = kind
      ? el("p", "cwc-hint cwc-now", icon(kind), el("span", "", el("strong", "", `${t(`courses.part.${kind}`)}. `), this.placingHint(kind)))
      : el("p", "cw-muted cwc-hint", t(c.parts.length ? "courses.edit.choose" : "courses.edit.begin"));
    return [hint, el("div", "cwc-palette", ...groups), !kind && c.parts.length > 0 && this.count(c)];
  }

  private placingHint(kind: CoursePartKind): string {
    if (this.from) return t(kind === "wall" ? "courses.edit.wallEnd" : kind === "random" ? "courses.edit.areaEnd" : "courses.edit.platformEnd");
    if (this.placed) return t("courses.edit.another");
    const how = kind === "wall" ? "courses.edit.wallStart" : kind === "platform" ? "courses.edit.platformStart" : kind === "random" ? "courses.edit.areaStart" : kind === "gate" ? (this.course!.parts.some((p) => p.kind === "wall") ? "courses.edit.tapWall" : "courses.edit.tapGate") : "courses.edit.tapFloor";
    return `${t(`courses.about.${kind}`)} ${t(how)}`;
  }

  private properties(p: CoursePart, c: Course): Child[] {
    const set = (change: object): void => this.setPart(p.id, change as Partial<CoursePart>);
    const rows: Child[] = [];
    switch (p.kind) {
      case "spawn":
        if (c.mode === "teams") {
          rows.push(choice("team", t("courses.prop.team"), [0, 1, 2, 3, 4].map((n) => [n, n ? String(n) : t("courses.prop.everyone"), TEAM_COLORS[n]] as const), p.team, (team) => set({ team })));
        }
        break;
      case "checkpoint":
        rows.push(stepper("n", t("courses.prop.order"), p.n, 1, Math.max(p.n, ...c.parts.map((q) => (q.kind === "checkpoint" ? q.n : 0))), 1, (n) => set({ n })));
        break;
      case "coin":
        rows.push(
          stepper("points", t("courses.prop.points"), p.points, 1, 100, 1, (n) => set({ points: n })),
          choice("shared", t("courses.prop.coinFor"), [[false, t("courses.prop.coinEach")], [true, t("courses.prop.coinFirst")]] as const, p.shared, (shared) => set({ shared }))
        );
        break;
      case "plate":
        rows.push(
          this.opensRow(p, c),
          c.mode !== "race" && stepper("people", t("courses.prop.people"), p.people, 1, 4, 1, (people) => set({ people })),
          stepper("hold", t("courses.prop.hold"), p.hold, 0, 60, 1, (hold) => set({ hold }), seconds)
        );
        break;
      case "switch":
        rows.push(
          this.opensRow(p, c),
          choice("flip", t("courses.prop.switchMode"), [[false, t("courses.prop.switchStays")], [true, t("courses.prop.switchFlips")]] as const, p.flip, (flip) => set({ flip }))
        );
        break;
      case "timer":
        rows.push(
          this.opensRow(p, c),
          stepper("on", t("courses.prop.onFor"), p.on, 1, 60, 1, (on) => set({ on }), seconds),
          stepper("off", t("courses.prop.offFor"), p.off, 1, 60, 1, (off) => set({ off }), seconds)
        );
        break;
      case "gate":
      case "finish":
        rows.push(...this.needsRows(p, c));
        break;
      case "platform":
        rows.push(
          stepper("speed", t("courses.prop.speed"), p.speed, 1, 4, 1, (speed) => set({ speed })),
          stepper("wait", t("courses.prop.wait"), p.wait, 1, 10, 1, (wait) => set({ wait }), seconds)
        );
        break;
      case "drop":
        rows.push(
          stepper("after", t("courses.prop.fallsAfter"), p.after, 1, 5, 1, (after) => set({ after }), seconds),
          stepper("back", t("courses.prop.comesBack"), p.back, 1, 60, 1, (back) => set({ back }), seconds)
        );
        break;
      case "random": {
        const inside = choices(c).get(p)?.length ?? 0;
        rows.push(stepper("show", t("courses.prop.showSome"), Math.min(p.show, inside), 0, inside, 1, (show) => set({ show }), (n) => t("courses.prop.someOf", { n, of: inside })));
        break;
      }
      case "counter":
        rows.push(choice("show", t("courses.prop.shows"), (["score", "time", "best"] as const).map((s) => [s, t(`courses.prop.show.${s}`)] as const), p.show, (show) => set({ show })));
    }
    const wrong = [
      ...this.problems.filter((q) => q.part === p.id && !(q.code === "noKey" && isLock(p) && (p.needs.by.length || p.needs.score))).map((q) => `courses.problem.${q.code}`),
      ...this.tips().filter((q) => q.part === p.id).map((q) => (q.code === "wayAround" ? "courses.tip.wayAroundDots" : `courses.tip.${q.code}`)),
    ];
    return [
      el("p", "cwc-hint cwc-now", icon(p.kind), el("span", "", el("strong", "", `${this.name(p)}. `), `${t(`courses.about.${p.kind}`)} `, el("span", "cw-muted", t("courses.edit.drag")))),
      ...wrong.map((key) => el("p", "cwc-problem", t(key), key === "courses.tip.wayAroundDots" && add("wall", () => this.take("wall")))),
      el("div", "cwc-rows", ...rows.filter((r): r is Node => r instanceof Node)),
    ];
  }

  private link(lock: string, key: string, on: boolean): void {
    this.change((c) => {
      const p = c.parts.find((q) => q.id === lock);
      if (p && isLock(p)) p.needs.by = on ? [...p.needs.by, key] : p.needs.by.filter((k) => k !== key);
    });
  }

  /** On a plate, switch or timer: the gates and finishes it opens. */
  private opensRow(p: KeyPart, c: Course): HTMLElement {
    const { color } = keyMark(c, p.id);
    const chips = c.parts.filter(isLock).map((q) => {
      const on = q.needs.by.includes(p.id);
      return chip(`opens-${q.id}`, this.name(q), on, color, () => this.link(q.id, p.id, !on));
    });
    return row(t("courses.prop.opens"), t(c.parts.some((q) => isLock(q) && q.needs.by.includes(p.id)) ? "courses.prop.connected" : "courses.prop.connect"), ...chips,
      !c.parts.some((q) => q.kind === "gate") && add("gate", () => this.take("gate")));
  }

  /** On a gate or finish: what opens it. */
  private needsRows(p: LockPart, c: Course): Child[] {
    const n = p.needs;
    const gate = p.kind === "gate";
    const set = (change: Partial<Needs>): void => this.setPart(p.id, { needs: { ...n, ...change } } as Partial<CoursePart>);
    const keys = c.parts.filter(isKey);
    const total = surePoints(c);
    if (!gate && !keys.length && !total) return [];
    return [
      row(t(n.open ? "courses.prop.shutBy" : gate ? "courses.prop.openedBy" : "courses.prop.finishNeeds"), keys.length ? t(n.by.length ? "courses.prop.connected" : "courses.prop.connect") : "",
        ...keys.map((k) => chip(`by-${k.id}`, this.name(k), n.by.includes(k.id), keyMark(c, k.id).color, () => this.link(p.id, k.id, !n.by.includes(k.id)))),
        ...(gate ? (["switch", "plate", "timer"] as const).map((k) => add(k, () => this.take(k, p.id))) : [])),
      n.by.length > 1 && choice("any", t("courses.prop.howMany"), [[false, t("courses.prop.all")], [true, t("courses.prop.any")]] as const, n.any, (any) => set({ any })),
      !n.open && total > 0 && stepper("score", t("courses.prop.needScore"), n.score, 0, Math.max(total, n.score), 1, (score) => set({ score }), (v) => (v ? `★ ${v}` : t("courses.rule.none"))),
      gate && choice("open", t("courses.prop.atFirst"), [[false, t("courses.prop.shut")], [true, t("courses.prop.isOpen")]] as const, n.open, (open) => set({ open, score: 0 })),
    ];
  }

  /* ---------------- rules ---------------- */

  private text(id: "name" | "hint", max: number): HTMLElement {
    const input = el(id === "name" ? "input" : "textarea", "gw__input cwc-input");
    input.value = this.course![id];
    input.maxLength = max;
    input.dataset.id = id;
    input.placeholder = t(`courses.rule.${id}Example`);
    if (input instanceof HTMLTextAreaElement) input.rows = 2;
    input.addEventListener("input", () => this.change((d) => (d[id] = input.value), { quiet: true }));
    return el("label", "cwc-row cwc-row--text", el("span", "", t(`courses.rule.${id}`)), input);
  }

  private rules(c: Course): Child[] {
    const set = (change: Partial<Course>): void => this.change((d) => Object.assign(d, change));
    const total = surePoints(c);
    return [
      el("div", "cwc-rows",
        this.text("name", COURSE_LIMITS.name),
        this.text("hint", COURSE_LIMITS.hint),
        choice("mode", t("courses.rule.mode"), (["race", "coop", "teams"] as const).map((m) => [m, t(`courses.mode.${m}`)] as const), c.mode, (mode) => set({ mode }), t(`courses.modeAbout.${c.mode}`)),
        choice("win", t("courses.rule.win"), (["finish", "score"] as const).map((w) => [w, t(`courses.win.${w}`)] as const), c.win, (win) => set({ win }),
          c.win === "score" && !total ? t("courses.winAbout.noStars") : t(`courses.winAbout.${c.mode === "coop" ? "together" : "against"}.${c.win}`, { n: total })),
        c.win === "score" && stepper("target", t("courses.rule.target"), c.target, 0, Math.max(total, c.target), 1, (target) => set({ target }), (n) => (n ? `★ ${n}` : t("courses.rule.noTarget"))),
        c.mode !== "race" && c.win === "finish" && choice("finishBy", t("courses.rule.finishBy"), (["all", "one"] as const).map((f) => [f, t(`courses.finishBy.${f}`)] as const), c.finishBy, (finishBy) => set({ finishBy })),
        stepper("seconds", t("courses.rule.time"), c.seconds, 30, 900, 30, (n) => set({ seconds: n }), (n) => clock(n * 1000)),
        stepper("minPlayers", t("courses.rule.minPlayers"), c.minPlayers, 1, 8, 1, (n) => set({ minPlayers: n, maxPlayers: Math.max(n, c.maxPlayers) })),
        stepper("maxPlayers", t("courses.rule.maxPlayers"), c.maxPlayers, c.minPlayers, COURSE_LIMITS.players, 1, (n) => set({ maxPlayers: n }))),
    ];
  }

  /* ---------------- publishing ---------------- */

  /** Who gets in, and what the owner can do about it. */
  private who(): string {
    if (this.o.isPublic()) return t("courses.publish.public");
    const lacks = this.o.publicNeeds();
    return `${t(this.doorOnly ? "courses.publish.home" : "courses.publish.private")} ${lacks ? t("courses.publish.blocks", lacks) : t("courses.publish.canOpen")}`;
  }

  private settings(): Child {
    return !this.o.publicNeeds() && this.o.roomSettings && button("room", "cw-btn", t("courses.publish.room"), this.o.roomSettings);
  }

  private publishing(c: Course): Child[] {
    const missing = this.problems.filter((p) => p.code !== "noName");
    const line = (id: string, code: string, part?: CoursePart, kind?: CoursePartKind): HTMLElement => {
      const b = button(id, "cwc-problem cwc-problem--line", part || kind ? icon(part?.kind ?? kind!) : "!", () => {
        if (kind) return this.take(kind);
        if (!part) return this.go("rules");
        this.view = "parts";
        this.select(part.id);
        this.render();
      });
      b.append(el("span", "", part && el("strong", "", `${this.name(part)}: `), t(code)));
      return b;
    };
    const find = (id?: string): CoursePart | undefined => c.parts.find((q) => q.id === id);
    const tips = this.tips().map((tip, i) => line(`tip-${i}`, `courses.tip.${tip.code}`, find(tip.part)));
    if (missing.length) {
      return [
        el("p", "cwc-hint", el("strong", "", t("courses.check.fix"))),
        ...missing.map((p, i) => line(`problem-${i}`, `courses.problem.${p.code}`, find(p.part), p.code === "noSpawn" ? "spawn" : p.code === "noFinish" ? "finish" : p.code === "noScore" ? "coin" : undefined)),
      ];
    }
    const current = this.live && !this.changed && !this.dirty && !this.savingSince;
    const who = this.who();
    if (current) {
      return [
        el("p", "cwc-hint", el("strong", "", `${t("courses.publish.done")} `), t("courses.publish.how"), " ", who),
        el("div", "cwc-actions",
          button("play", "cw-btn cw-btn--primary", t("courses.play"), () => this.o.play()),
          !this.doorOnly && button("share", "cw-btn", t(this.o.isPublic() ? "courses.share" : "courses.publish.code"), () => this.o.share()),
          !this.o.isPublic() && this.settings(),
          button("offline", "cw-btn cw-btn--danger", t(this.confirming ? "courses.edit.offlineSure" : "courses.edit.offline"), () => {
            if (this.confirming) this.o.send({ type: "courses", op: "unpublish" });
            this.confirming = !this.confirming;
            this.render();
          })),
      ];
    }
    const name = this.text("name", COURSE_LIMITS.name);
    const publish = (): void => {
      const input = name.querySelector("input")!;
      if (input.value.trim()) {
        input.blur();
        return this.then("publish");
      }
      input.focus();
      this.say(t("courses.publish.nameFirst"));
    };
    name.addEventListener("keydown", (e) => e.key === "Enter" && publish());
    return [
      el("p", "cwc-hint", el("strong", "", `${t(this.live ? "courses.publish.changes" : "courses.publish.ready")} `), who),
      name,
      el("div", "cwc-actions", button("publish-now", "cw-btn cw-btn--primary", t(this.live ? "courses.edit.publishAgain" : "courses.publish.now"), publish),
        !this.o.isPublic() && this.settings(),
        !this.tested && !this.live && c.mode === "race" && c.minPlayers === 1 && el("span", "cw-muted cwc-hint", t("courses.publish.testFirst"))),
      tips.length > 0 && el("p", "cwc-hint cwc-tips", t("courses.check.tips")),
      ...tips,
      this.live && el("p", "cw-muted cwc-hint", t("courses.check.results")),
    ];
  }
}

const same = (a: Tile, b: Tile): boolean => tileKey(a) === tileKey(b);
/** Where a part ends up when it is dragged: a platform by the end that was grabbed. */
const movedTiles = (part: CoursePart, grab: Tile, to: Tile): Tile[] =>
  (part.kind === "wall" || part.kind === "random" ? wallTiles(part) : partTiles(part)).map((q) => ({ x: q.x + to.x - grab.x, z: q.z + to.z - grab.z }));
const seconds = (n: number): string => t("courses.seconds", { n });

function newId(parts: readonly CoursePart[]): string {
  for (;;) {
    const id = Math.random().toString(36).slice(2, 8);
    if (id && !parts.some((p) => p.id === id)) return id;
  }
}

function row(label: string, about: string, ...controls: Child[]): HTMLElement {
  const box = el("div", "cwc-choice", ...controls);
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", label);
  const whole = el("div", "cwc-row", el("span", "", label, about && el("small", "cw-muted", about)), box);
  whole.dataset.pageKeep = "";
  return whole;
}

/** Something that is connected or not. */
function chip(id: string, label: string, on: boolean, color: string, press: () => void): HTMLElement {
  const b = button(id, "cwc-option", `${on ? "✓ " : ""}${label}`, press);
  b.setAttribute("aria-pressed", String(on));
  b.style.setProperty("--cwc-color", color);
  return b;
}
function add(kind: CoursePartKind, press: () => void): HTMLElement {
  return button(`add-${kind}`, "cwc-option cwc-option--add", t("courses.prop.add", { part: t(`courses.part.${kind}`) }), press);
}

function stepper(id: string, label: string, value: number, min: number, max: number, by: number, set: (n: number) => void, say: (n: number) => string = String): HTMLElement {
  const step = (dir: -1 | 1): HTMLButtonElement => {
    const b = button(`${id}${dir}`, "cw-btn cwc-square", dir < 0 ? "−" : "+", () => set(Math.max(min, Math.min(max, value + dir * by))));
    b.disabled = dir < 0 ? value <= min : value >= max;
    b.setAttribute("aria-label", `${label} ${dir < 0 ? "−" : "+"}`);
    return b;
  };
  return el("div", "cwc-row", el("span", "", label), el("div", "cwc-stepper", step(-1), el("output", "", say(value)), step(1)));
}

function choice<T>(id: string, label: string, options: ReadonlyArray<readonly [T, string, string?]>, value: T, set: (v: T) => void, about = ""): HTMLElement {
  return row(label, about, ...options.map(([v, name, color], i) => {
    const b = button(`${id}:${i}`, "cwc-option", name, () => set(v));
    b.setAttribute("aria-pressed", String(v === value));
    if (color) b.style.setProperty("--cwc-color", color);
    return b;
  }));
}
