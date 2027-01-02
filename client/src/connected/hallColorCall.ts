/** Color Call on screen: the colors with their symbols, tiles and players that fall, and what the bar says. */
import * as THREE from "three";
import { t } from "@nspace/i18n";
import type { Game } from "../game/Game.js";
import { CELL_PX, colorOf, drawCell, gridTile, markOf } from "./hallColorCallDraw.js";
import type { Meters } from "./hallMeter.js";
import type { ColorCallView, HallArea, HallGameUi, HallPlayer, HallRun, HallTask } from "./hallTypes.js";
import { A5, B5, D5, D6, E6, F5, type Ear } from "./worlds/ear.js";
import { Beside } from "./worlds/beside.js";
import { Goal } from "./worlds/goal.js";
import { chance, clamp, easeOut } from "./worlds/things.js";

/** The same as in `server/src/hall/colorCall.ts`. */
export const SIDE = 9;
export const HALF = (SIDE - 1) / 2;
/** Each color has a note, in the order of `COLORS`, so that the call can be heard as well. */
const NOTES = [D5, B5, A5, F5, D6, E6] as const;
/** Behind two sides of the floor is where people stand who do not play, up to so many tiles from the middle. */
export const STAND = HALF + 4;
const GRAVITY = 14;
const FALL_MS = 1300;
/** They do not all let go at once. */
export const LETS_GO_MS = 160;
/** So long after the floor let go, a player is far below it. */
export const GONE_MS = 850;

const ringOf = (i: number): number => Math.max(Math.abs((i % SIDE) - HALF), Math.abs(Math.floor(i / SIDE) - HALF));
/** Tiles from the middle to the edge of what is there. */
export const halfOf = (cells: string): number => [...cells].reduce((most, c, i) => (c === "." ? most : Math.max(most, ringOf(i))), 0);
/** The floor cracks. The edge alone does not count: it breaks off anyway. */
export function cracked(cells: string): boolean {
  const half = halfOf(cells);
  return [...cells].some((c, i) => c === "x" && ringOf(i) < half);
}
/** Something is on the floor to see. */
const drawn = (cells: string): boolean => /[^.n]/.test(cells);
/** So long until the floor has hidden or shown its colors. */
export const FADE_MS = 220;

/** Behind the title: new colors roll over the floor, and after a while all but one of them go out. */
const ROLLS_MS = 1500;
const CALLS_MS = 3400;
const ROUND_MS = 5600;
const TITLE_COLORS = 5;
/** Patches of color, others in each round. */
export function titleCells(round: number): string {
  const seeds = Array.from({ length: 11 }, (_, i) => ({ x: chance(round * 31 + i * 3) * SIDE, z: chance(round * 17 + i * 7 + 5) * SIDE, color: i % TITLE_COLORS }));
  return Array.from({ length: SIDE * SIDE }, (_, i) => {
    const far = (s: { x: number; z: number }): number => Math.abs((i % SIDE) - s.x) + Math.abs(Math.floor(i / SIDE) - s.z);
    return String(seeds.reduce((a, b) => (far(b) < far(a) ? b : a)).color);
  }).join("");
}

/** What somebody has left. Null in a recording from before there were lives. */
const livesOf = ({ view }: HallRun, address: string): number | null => view.lives?.left[address] ?? null;
/** What stands at the upper edge. With others also who is still in it, and who is ahead. */
export function callMeters(run: HallRun): Meters {
  const me = run.players.find((p) => p.me);
  const { lives } = run.view;
  const stage = t("hall.round", { n: run.view.round });
  if (!lives) return { stage };
  const worth = (p: HallPlayer): number => (p.out ? 0 : 1e9) + p.points;
  return {
    stage,
    ...(me && lives.of > 1 ? { lives: { left: livesOf(run, me.address) ?? 0, of: lives.of } } : {}),
    // With one life there is nothing to count: whoever is out is seen to be.
    ...(run.mode === "together" ? { people: [...run.players].sort((a, b) => worth(b) - worth(a)).map((p) => ({ a: p.address, text: `${lives.of > 1 ? "♥".repeat(livesOf(run, p.address) ?? 0) : ""} ${p.points.toLocaleString()}`.trim() })) } : {}),
  };
}

/** What the bar says. `safe`: the tile they stand on stays (`safeOn`). */
export function callTask(run: HallRun, safe: boolean | null): HallTask {
  const { view: v } = run;
  const me = run.players.find((p) => p.me);
  if (run.phase !== "go") return { text: t("hall.getReady"), mark: markOf("*") };
  if (v.step === "drop" || v.step === "back") {
    const still = run.players.filter((p) => !p.out);
    const all = still.length > 1 && still.every((p) => v.fell.includes(p.address) && !livesOf(run, p.address));
    if (v.again) return { text: t("hall.cc.again") };
    if (v.step === "drop" && all) return { text: t("hall.cc.allFell"), tone: "bad" };
  }
  if (v.step === "drop") {
    const left = me ? livesOf(run, me.address) : null;
    if (me && v.fell.includes(me.address)) return { text: left ? t("hall.lives", { n: left }) : t("hall.cc.fell"), tone: "bad" };
    if (me && !me.out && me.gained) return { text: `+${me.gained}`, mark: markOf("s"), tone: "good", wordless: true };
  }
  // After that they watch like everybody else beside the floor.
  if (me?.out && (v.step === "drop" || v.step === "back")) return { text: t("hall.out") };
  // Whoever watches still sees which color it was.
  const hidden = v.step === "move" || v.step === "show" || (v.step === "drop" && v.kind === "call");
  if (safe !== null) return { text: t(`hall.cc.cracks.${safe ? "safe" : "look"}`), mark: markOf(safe ? "s" : "x"), tone: safe ? "good" : "bad" };
  const mark = { call: v.call < 0 ? "*" : String(v.call), memory: hidden ? "?" : "s", cracks: "x" }[v.kind];
  const text = v.step === "look" ? t("hall.cc.memory.look")
    : !hidden ? t(`hall.cc.next.${v.kind}`)
    : v.kind === "call" ? (v.step === "move" ? t("hall.cc.find", { color: t(`hall.cc.color.${v.call}`) }) : t(`hall.cc.color.${v.call}`))
    : v.kind === "memory" ? t("hall.cc.memory.go")
    : t(`hall.cc.cracks.${cracked(v.cells) ? "look" : "wait"}`);
  return { text, mark: markOf(mark) };
}

/** Once the floor cracks: whether the tile they stand on stays. A crack below their own figure is hard to see. */
export function safeOn({ view: v, phase, players }: HallRun, where: (address: string) => { x: number; z: number } | null): boolean | null {
  const me = players.find((p) => p.me && !p.out);
  if (!me || phase !== "go" || v.step !== "move" || v.kind !== "cracks" || !cracked(v.cells)) return null;
  const at = where(me.address);
  return at ? v.cells[(Math.round(at.z) + HALF) * SIDE + Math.round(at.x) + HALF] === "n" : null;
}
/** The time that counts, while they look or walk. */
export const callClock = ({ phase, view }: Pick<HallRun, "phase" | "view">): { leftMs: number; totalMs: number } | null =>
  phase === "go" && (view.step === "look" || view.step === "move") ? view : null;

type Falling = { from: number; tiles: Array<{ x: number; z: number; after: number; spin: number }>; people: string[] };

/** What the next step of a run sounds like to whoever plays. */
export function callSounds(ear: Ear, { phase, players, view }: HallRun, before: ColorCallView): void {
  const me = players.find((p) => p.me);
  if (before.step !== "drop" && view.step === "drop") {
    const fell = !!me && !me.out && view.fell.includes(me.address);
    // Whoever stands hears that they stand, and the floor only behind it.
    ear.air(700, 160, { d: 420, g: fell ? 0.2 : 0.1 });
    if (fell) ear.glide(D5, D5 / 3, { d: 620, g: 0.1, in: LETS_GO_MS });
    else if (me && !me.out) ear.bell(NOTES[view.call] ?? A5, { in: 60, g: 0.2 });
  }
  if (phase === "go" && before.step !== "move" && view.step === "move") {
    if (view.kind === "call") ear.bell(NOTES[view.call]!, { g: 0.24, d: 700 });
    else ear.wood(A5, { g: 0.14, d: 120 });
  }
  if (view.step === "move" && before.step === "move" && cracked(view.cells) && !cracked(before.cells)) ear.air(2400, 500, { a: 2, d: 180, g: 0.24 });
}

export class ColorCallUi implements HallGameUi {
  private readonly root = new THREE.Group();
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  /** Lies on top of the floor of the room, which is darker and has no symbols. */
  private readonly marks: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Lines between the tiles, so everybody can count where something was. */
  private readonly grid: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly boxes: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
  /** Where they walk to. */
  private readonly aim = new Goal(this.root);
  /** Names are gone while everybody looks for a tile: this is which one they are. */
  private readonly own = [[0.345, 0.465, 0x1b2038, 0.34], [0.37, 0.44, 0xffffff, 0.95]].map(([inner, outer, color, opacity]) => new THREE.Mesh(new THREE.RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false })));
  /** Everybody runs to the same color. On one tile they stand next to each other, and nobody covers this player. */
  private readonly sides = new Beside();
  private readonly aside = new Set<string>();
  private aimed = "";
  private run: HallRun | null = null;
  private view: ColorCallView | null = null;
  private runId = 0;
  /** What `task` has said of the tile they stand on, when the floor cracks. */
  private toldSafe: boolean | null = null;
  private falling: Falling | null = null;
  private fade: { from: number; to: 0 | 1 } | null = null;
  /** How visible names were before a run hid them. */
  private readonly names = new Map<string, number>();
  private shownNames = 1;
  private lastFrame = 0;
  /** Nobody plays yet: since when, and what was drawn last. */
  private titled: { from: number; drawn: string } | null = null;
  private readonly at = new THREE.Object3D();

  /** `ear`: null in a recording. */
  constructor(private readonly game: Game, private readonly ear: Ear | null) {
    this.canvas.width = this.canvas.height = SIDE * CELL_PX;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.marks = new THREE.Mesh(
      new THREE.PlaneGeometry(SIDE, SIDE).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false, toneMapped: false })
    );
    this.marks.position.y = 0.03;
    this.marks.renderOrder = 1;
    const lines = new THREE.CanvasTexture(gridTile());
    lines.wrapS = lines.wrapT = THREE.RepeatWrapping;
    this.grid = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: lines, transparent: true, depthWrite: false, toneMapped: false })
    );
    this.grid.position.y = 0.02;
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 0.16, 0.98), new THREE.MeshLambertMaterial(), SIDE * SIDE);
    this.boxes.frustumCulled = false;
    this.boxes.count = 0;
    this.own.forEach((ring, i) => {
      ring.position.y = 0.04 + i * 0.004;
      ring.renderOrder = 1.5;
      ring.visible = false;
    });
    this.root.add(this.grid, this.marks, this.boxes, ...this.own);
  }

  update(run: HallRun | null, now: number): void {
    const view = run?.view ?? null;
    this.run = run;
    if (!run || !view) {
      this.view = this.titled = null;
      this.aim.clear();
      this.land();
      this.standAlone();
      this.showNames();
      this.root.removeFromParent();
      return;
    }
    const before = this.runId === run.id ? this.view : null;
    this.runId = run.id;
    this.view = view;
    if (!this.root.parent) this.game.overlayView().scene.add(this.root);
    if (run.phase === "choose") {
      if (!this.titled) this.standAlone();
      this.titled ??= { from: now, drawn: "" };
      this.fade = null;
    } else if (before?.cells !== view.cells || this.titled) {
      this.titled = null;
      this.drawMarks(view, before, now);
    }
    const side = 2 * halfOf(view.cells) + 1;
    this.grid.visible = view.step !== "drop";
    this.grid.scale.set(side, 1, side);
    this.grid.material.map!.repeat.set(side, side);
    if (before && before.step !== "drop" && view.step === "drop") this.letGo(before.cells, view, now);
    if (view.step !== "drop") this.land();
    if (this.ear && before) callSounds(this.ear, run, before);
  }

  frame(now: number): boolean {
    if (this.titled) return this.drawTitle(this.titled, now);
    const since = Math.min(100, now - this.lastFrame);
    const named = [this.dimNames(now), this.fadeMarks(now), this.mark(now)].some(Boolean);
    this.standBeside(since);
    const f = this.falling;
    if (!f) return named;
    const t = now - f.from;
    f.tiles.forEach((tile, i) => {
      const s = Math.max(0, t - tile.after) / 1000;
      this.at.position.set(tile.x, -0.08 - (GRAVITY / 2) * s * s, tile.z);
      this.at.rotation.set(tile.spin * s, 0, tile.spin * 0.7 * s);
      this.at.scale.setScalar(Math.max(0.001, Math.min(1, (FALL_MS - t) / 350)));
      this.at.updateMatrix();
      this.boxes.setMatrixAt(i, this.at.matrix);
    });
    this.boxes.instanceMatrix.needsUpdate = true;
    const d = this.game.avatarIdenticonDiameter();
    const s = Math.max(0, t - LETS_GO_MS) / 1000;
    for (const address of f.people) {
      const body = this.game.getAvatarIdenticonSprite(address);
      if (!body) continue;
      const small = Math.max(0.001, Math.min(1, (FALL_MS - t) / 350));
      body.position.y = d / 2 - (GRAVITY / 2) * s * s;
      body.scale.set(d * small, d * small, 1);
    }
    if (t > FALL_MS) this.boxes.count = 0;
    return true;
  }

  private mark(now: number): boolean {
    if (!this.ear) return false;
    const goal = this.run ? this.game.getWalkGoal() : null;
    const key = goal ? `${goal.x},${goal.z}` : "";
    if (goal && key !== this.aimed) this.aim.put(goal, 0.02, true, now);
    this.aimed = key;
    this.aim.frame(now, !goal, { x: NaN, z: NaN });
    return !!goal;
  }

  task(run: HallRun): HallTask {
    return callTask(run, (this.toldSafe = this.safe(run)));
  }

  turned(run: HallRun): boolean {
    return this.toldSafe !== this.safe(run);
  }
  private safe(run: HallRun): boolean | null {
    return safeOn(run, (address) => this.game.getAvatarIdenticonSprite(address)?.parent?.position ?? null);
  }

  progress(run: HallRun): string {
    return t("hall.round", { n: run.view.round });
  }
  meters(run: HallRun): Meters {
    return run.phase === "go" || run.phase === "ready" ? callMeters(run) : {};
  }

  clock({ phase, view }: HallRun): { leftMs: number; totalMs: number } | null {
    return callClock({ phase, view });
  }

  goneAt(run: HallRun): number | null {
    const f = this.falling;
    // With a life left they stand on the floor again right after it.
    return f && run.mode !== "together" && run.players.some((p) => p.me && f.people.includes(p.address) && !livesOf(run, p.address)) ? f.from + GONE_MS : null;
  }

  held(run: HallRun): boolean {
    return run.phase === "go" && (run.view.step === "show" || run.view.step === "drop") && run.players.some((p) => p.me && !p.out);
  }

  stage(run: HallRun): HallArea {
    const plays = run.players.some((p) => p.me && !p.out);
    if (!plays) return { minX: -STAND, maxX: HALF, minZ: -STAND, maxZ: HALF };
    const half = halfOf(run.view.cells) || HALF;
    return { minX: -half, maxX: half, minZ: -half, maxZ: half };
  }

  dispose(): void {
    this.update(null, 0);
    this.ear?.dispose();
    this.grid.geometry.dispose();
    this.grid.material.map?.dispose();
    this.grid.material.dispose();
    this.marks.geometry.dispose();
    this.marks.material.dispose();
    this.texture.dispose();
    for (const ring of this.own) {
      ring.geometry.dispose();
      ring.material.dispose();
    }
    this.boxes.geometry.dispose();
    this.boxes.material.dispose();
    this.boxes.dispose();
  }

  /* ---------------- the floor ---------------- */

  private drawMarks({ cells, step }: ColorCallView, before: ColorCallView | null, now: number): void {
    const had = !!before && drawn(before.cells);
    if (had && !drawn(cells) && step === "move") {
      this.fade = { from: now, to: 0 };
      return;
    }
    this.fade = !had && (step === "look" || step === "show") ? { from: now, to: 1 } : null;
    this.marks.material.opacity = this.fade ? 0 : 1;
    // The browser does not send an empty canvas to the graphics card: what was there would stay.
    this.marks.visible = drawn(cells);
    const g = this.marks.visible && this.canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    [...cells].forEach((cell, i) => {
      if (cell === "." || cell === "n") return;
      g.save();
      g.translate(((i % SIDE) + 0.5) * CELL_PX, (Math.floor(i / SIDE) + 0.5) * CELL_PX);
      drawCell(g, cell, i);
      g.restore();
    });
    this.texture.needsUpdate = true;
  }

  private drawTitle(on: NonNullable<ColorCallUi["titled"]>, now: number): boolean {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = still ? CALLS_MS - 1 : now - on.from;
    const round = Math.floor(t / ROUND_MS);
    const at = t % ROUND_MS;
    // Nothing moves in between, and then nothing is drawn.
    const says = `${round}|${at < ROLLS_MS ? at : at < CALLS_MS ? "all" : Math.min(at, CALLS_MS + 420)}`;
    if (says === on.drawn) return true;
    on.drawn = says;
    this.marks.visible = true;
    this.marks.material.opacity = 1;
    const g = this.canvas.getContext("2d");
    if (!g) return false;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const cells = titleCells(round);
    const called = cells[Math.floor(SIDE * SIDE * chance(round * 13 + 2))]!;
    const out = clamp((at - CALLS_MS) / 420);
    // What stood until now waits for the new ones to come.
    const before = round ? titleCells(round - 1) : "";
    const stood = round ? before[Math.floor(SIDE * SIDE * chance((round - 1) * 13 + 2))]! : "";
    for (let i = 0; i < SIDE * SIDE; i++) {
      const [x, z] = [i % SIDE, Math.floor(i / SIDE)];
      const came = clamp((at - (x + z) * 62) / 340);
      const put = (cell: string, size: number, alpha: number): void => {
        if (size <= 0 || alpha <= 0) return;
        g.save();
        g.globalAlpha = alpha;
        g.translate((x + 0.5) * CELL_PX, (z + 0.5) * CELL_PX);
        g.scale(size, size);
        drawCell(g, cell, i);
        g.restore();
      };
      if (came < 1 && before[i] === stood && stood) put(stood, 1, 1);
      put(cells[i]!, easeOut(came), cells[i] === called ? 1 : 1 - out);
    }
    this.texture.needsUpdate = true;
    return true;
  }

  private fadeMarks(now: number): boolean {
    if (!this.fade) return false;
    const { from, to } = this.fade;
    const p = Math.min(1, (now - from) / FADE_MS);
    this.marks.material.opacity = to ? p : 1 - p;
    if (p < 1) return true;
    this.marks.visible = to === 1;
    this.fade = null;
    return true;
  }

  /** The tiles that are gone now fall as they looked a moment ago. */
  private letGo(before: string, view: ColorCallView, now: number): void {
    const color = new THREE.Color();
    const tiles: Falling["tiles"] = [];
    [...before].forEach((cell, i) => {
      if (cell === "." || view.cells[i] !== ".") return;
      this.boxes.setColorAt(tiles.length, color.setHex(colorOf(cell)));
      const r = ((i * 7919) % 97) / 97;
      tiles.push({ x: (i % SIDE) - HALF, z: Math.floor(i / SIDE) - HALF, after: r * LETS_GO_MS, spin: (r - 0.5) * 3 });
    });
    this.boxes.count = tiles.length;
    if (this.boxes.instanceColor) this.boxes.instanceColor.needsUpdate = true;
    this.falling = { from: now, tiles, people: [...view.fell] };
    this.frame(now);
  }

  /** Everybody stands again, wherever the server puts them. */
  private land(): void {
    if (!this.falling) return;
    const d = this.game.avatarIdenticonDiameter();
    for (const address of this.falling.people) {
      const body = this.game.getAvatarIdenticonSprite(address);
      body?.position.set(0, d / 2, 0);
      body?.scale.set(d, d, 1);
    }
    this.boxes.count = 0;
    this.falling = null;
  }

  private standBeside(dt: number): void {
    const { run, falling } = this;
    if (!run || run.mode !== "together") return;
    const all = run.phase === "over" ? [] : run.players.filter((p) => !p.out && !falling?.people.includes(p.address)).sort((a, b) => Number(b.me) - Number(a.me));
    const bodies = all.flatMap((p) => {
      const body = this.game.getAvatarIdenticonSprite(p.address);
      return body?.parent ? [{ p, body, at: body.parent.position }] : [];
    });
    this.sides.frame(bodies.map(({ p, at }) => [p.address, { x: Math.round(at.x), z: Math.round(at.z) }]), dt);
    for (const { p, body } of bodies) {
      const { x, z } = this.sides.of(p.address);
      [body.position.x, body.position.z] = [x, z];
      body.renderOrder = p.me ? 3 : 2;
      this.aside.add(p.address);
    }
    // Out, and on the stand again.
    for (const a of this.aside) if (!all.some((p) => p.address === a) && !falling?.people.includes(a)) this.straight(a);
    const me = bodies.find(({ p }) => p.me);
    for (const ring of this.own) {
      ring.visible = !!me && this.shownNames < 0.5;
      if (me) [ring.position.x, ring.position.z] = [me.at.x, me.at.z];
    }
  }
  private standAlone(): void {
    for (const address of this.aside) this.straight(address);
    this.sides.clear();
    for (const ring of this.own) ring.visible = false;
  }
  private straight(address: string): void {
    this.aside.delete(address);
    const body = this.game.getAvatarIdenticonSprite(address);
    if (!body) return;
    [body.position.x, body.position.z] = [0, 0];
    body.renderOrder = 2;
  }

  /** Names cover the tiles in front of a player, so they are gone while everybody looks for one. On the stand they are in nobody's way. */
  private dimNames(now: number): boolean {
    const { run } = this;
    if (!run) return false;
    // Alone everybody knows who it is.
    const goal = run.mode !== "together" || (run.phase === "go" && /look|move|show/.test(run.view.step)) ? 0 : 1;
    const by = Math.min(1, Math.max(0, now - this.lastFrame) / 200);
    this.lastFrame = now;
    this.shownNames += Math.sign(goal - this.shownNames) * Math.min(by, Math.abs(goal - this.shownNames));
    for (const p of run.players) {
      const name = nameOf(this.game.getAvatarIdenticonSprite(p.address));
      if (!name) continue;
      if (!this.names.has(p.address)) this.names.set(p.address, name.material.opacity);
      const falls = this.falling?.people.includes(p.address);
      name.material.opacity = falls ? 0 : p.out ? 1 : this.shownNames;
    }
    return this.shownNames !== goal;
  }

  private showNames(): void {
    for (const [address, opacity] of this.names) {
      const name = nameOf(this.game.getAvatarIdenticonSprite(address));
      if (name) name.material.opacity = opacity;
    }
    this.names.clear();
    this.shownNames = 1;
  }
}

const nameOf = (body: THREE.Sprite | null): THREE.Sprite | undefined => body?.parent?.userData["nameSprite"] as THREE.Sprite | undefined;
