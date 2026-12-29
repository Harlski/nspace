/** Color Call on screen: the colors with their symbols, tiles and players that fall, and what the bar says. */
import * as THREE from "three";
import { t } from "@nspace/i18n";
import type { Game } from "../game/Game.js";
import { CELL_PX, colorOf, drawCell, gridTile, markOf } from "./hallColorCallDraw.js";
import type { ColorCallView, HallCue, HallGameUi, HallRun, HallTask } from "./hallTypes.js";

/** The same as in `server/src/hall/colorCall.ts`. */
export const SIDE = 9;
const HALF = (SIDE - 1) / 2;
const GRAVITY = 14;
const FALL_MS = 1300;
/** They do not all let go at once. */
const LETS_GO_MS = 160;
/** So long after the floor let go, a player is far below it. */
const GONE_MS = 850;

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
const FADE_MS = 220;

type Falling = { from: number; tiles: Array<{ x: number; z: number; after: number; spin: number }>; people: string[] };

export class ColorCallUi implements HallGameUi {
  private readonly root = new THREE.Group();
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  /** Lies on top of the floor of the room, which is darker and has no symbols. */
  private readonly marks: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Lines between the tiles, so everybody can count where something was. */
  private readonly grid: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly boxes: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;
  private run: HallRun | null = null;
  private view: ColorCallView | null = null;
  private runId = 0;
  private falling: Falling | null = null;
  private fade: { from: number; to: 0 | 1 } | null = null;
  /** How visible names were before a run hid them. */
  private readonly names = new Map<string, number>();
  private shownNames = 1;
  private lastFrame = 0;
  private readonly at = new THREE.Object3D();

  constructor(private readonly game: Game, private readonly cue: (what: HallCue) => void) {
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
    this.root.add(this.grid, this.marks, this.boxes);
  }

  update(run: HallRun | null, now: number): void {
    const view = run?.view ?? null;
    this.run = run;
    if (!run || !view) {
      this.view = null;
      this.land();
      this.showNames();
      this.root.removeFromParent();
      return;
    }
    const before = this.runId === run.id ? this.view : null;
    this.runId = run.id;
    this.view = view;
    if (!this.root.parent) this.game.overlayView().scene.add(this.root);
    if (before?.cells !== view.cells) this.drawMarks(view, before, now);
    const side = 2 * halfOf(view.cells) + 1;
    this.grid.visible = view.step !== "drop";
    this.grid.scale.set(side, 1, side);
    this.grid.material.map!.repeat.set(side, side);
    const me = run.players.find((p) => p.me);
    if (before && before.step !== "drop" && view.step === "drop") {
      this.letGo(before.cells, view, now);
      this.cue("fall");
      if (me && !me.out) this.cue(view.fell.includes(me.address) ? "fell" : "held");
    }
    if (view.step !== "drop") this.land();
    if (before && before.step !== "move" && view.step === "move" && run.phase === "go") this.cue("call");
  }

  frame(now: number): boolean {
    const named = this.dimNames(now) || this.fadeMarks(now);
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

  task(run: HallRun): HallTask {
    const { view: v } = run;
    const me = run.players.find((p) => p.me);
    if (run.phase !== "go") return { text: t("hall.getReady"), mark: markOf("*") };
    if (v.step === "drop") {
      if (me && v.fell.includes(me.address)) return { text: t("hall.cc.fell"), tone: "bad" };
      if (me && !me.out && me.gained) return { text: `+${me.gained}`, mark: markOf("s"), tone: "good" };
    }
    if (me?.out) return { text: t("hall.out") };
    if (v.step === "back" && v.again) return { text: t("hall.cc.again") };
    const hidden = v.step === "move" || v.step === "show";
    const mark = { call: v.call < 0 ? "*" : String(v.call), memory: hidden ? "?" : "s", cracks: "x", luck: "n" }[v.kind];
    const text = v.step === "look" ? t("hall.cc.memory.look")
      : !hidden ? t(`hall.cc.next.${v.kind}`)
      : v.kind === "call" ? t(`hall.cc.color.${v.call}`)
      : v.kind === "memory" ? t("hall.cc.memory.go")
      : v.kind === "luck" ? t("hall.cc.luck")
      : t(`hall.cc.cracks.${cracked(v.cells) ? "look" : "wait"}`);
    return { text, mark: markOf(mark) };
  }

  /** The floor is empty now, so nobody has to look at two places at once. */
  ask(run: HallRun): HallTask | null {
    const { view: v } = run;
    if (run.phase !== "go" || v.step !== "move") return null;
    if (v.kind === "call") return { text: t("hall.cc.find", { color: t(`hall.cc.color.${v.call}`) }), mark: markOf(String(v.call)) };
    return v.kind === "memory" ? { text: t("hall.cc.memory.go"), mark: markOf("?") } : null;
  }

  progress(run: HallRun): string {
    return t("hall.round", { n: run.view.round });
  }

  clock({ phase, view }: HallRun): { leftMs: number; totalMs: number } | null {
    return phase === "go" && (view.step === "look" || view.step === "move") ? view : null;
  }

  goneAt(run: HallRun): number | null {
    const f = this.falling;
    return f && run.mode !== "together" && run.players.some((p) => p.me && f.people.includes(p.address)) ? f.from + GONE_MS : null;
  }

  held(run: HallRun): boolean {
    return run.phase === "go" && (run.view.step === "show" || run.view.step === "drop") && run.players.some((p) => p.me && !p.out);
  }

  stage(run: HallRun): { minX: number; maxX: number; minZ: number; maxZ: number } {
    const half = halfOf(run.view.cells) || HALF;
    // Whoever is out stands behind the floor and watches.
    const out = run.players.some((p) => p.me && p.out);
    return { minX: -half, maxX: half, minZ: out ? -HALF - 3 : -half, maxZ: half };
  }

  dispose(): void {
    this.update(null, 0);
    this.grid.geometry.dispose();
    this.grid.material.map?.dispose();
    this.grid.material.dispose();
    this.marks.geometry.dispose();
    this.marks.material.dispose();
    this.texture.dispose();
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

  /** Names cover the tiles in front of a player, so they are gone while everybody looks for one. On the stand they would cover each other. */
  private dimNames(now: number): boolean {
    const { run } = this;
    if (!run) return false;
    const goal = run.phase === "go" && /look|move|show/.test(run.view.step) ? 0 : 1;
    const by = Math.min(1, Math.max(0, now - this.lastFrame) / 200);
    this.lastFrame = now;
    this.shownNames += Math.sign(goal - this.shownNames) * Math.min(by, Math.abs(goal - this.shownNames));
    for (const p of run.players) {
      const name = nameOf(this.game.getAvatarIdenticonSprite(p.address));
      if (!name) continue;
      if (!this.names.has(p.address)) this.names.set(p.address, name.material.opacity);
      const falls = this.falling?.people.includes(p.address);
      name.material.opacity = falls || p.out ? 0 : this.shownNames;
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
