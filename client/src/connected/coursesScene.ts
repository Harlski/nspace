/** The parts of an experience as they stand in the room. Draws only: the server decides everything. */
import * as THREE from "three";
import {
  TEAM_COLORS, isLock, keyMark, meets, partTiles, platformAt, tileKey, wallKeys, wallTiles,
  type Course, type CoursePart, type Needs, type PartOf, type Tile,
} from "./coursesTypes.js";

/** What a run changes about them. `at`: ms into the run, or null when nobody plays. */
export type CourseLook = {
  at: number | null;
  /** Pixels that a tile's length takes on screen, so signs stay readable from far away. */
  px: number;
  /** Plates, switches and timers that are on. */
  on: ReadonlySet<string>;
  score: number;
  step: number;
  taken: ReadonlySet<string>;
  plates: Readonly<Record<string, number>>;
  counter(show: PartOf<"counter">["show"]): string;
};
/** `gate`: what a gate is called while it is being built, if there are several. */
export type CourseWords = { start: string; finish: string; gate(id: string): string };

type Token = { text: string; color?: string; off?: boolean };
type Piece = { part: CoursePart; group: THREE.Group; update(look: CourseLook, now: number): boolean };

const INK = "#0d1524";
const LABEL_PX = 64;
/** How tall a letter's sign is on screen at least, unless that takes more than so many times its size. */
const SIGN_PX = 19;
const SIGN_GROWS = 2.1;

/** A small sign that always faces the player. Redrawn only when it says something else. */
class Sign {
  readonly sprite: THREE.Sprite;
  private readonly canvas = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private said = "";
  private wide = 1;
  private grown = 1;
  constructor(private readonly height: number, y: number) {
    this.texture = this.newTexture();
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthWrite: false }));
    this.sprite.position.y = y;
    // It grows upwards, away from what it stands on.
    this.sprite.center.set(0.5, 0.25);
    this.sprite.renderOrder = 12;
  }
  private newTexture(): THREE.CanvasTexture {
    const t = new THREE.CanvasTexture(this.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  }
  say(tokens: readonly Token[]): void {
    const key = JSON.stringify(tokens);
    if (key === this.said) return;
    this.said = key;
    this.sprite.visible = tokens.length > 0;
    const ctx = this.canvas.getContext("2d");
    if (!ctx || !tokens.length) return;
    const font = `700 ${LABEL_PX * 0.56}px system-ui, sans-serif`;
    ctx.font = font;
    const widths = tokens.map((t) => Math.max(t.color ? LABEL_PX * 0.62 : 0, ctx.measureText(t.text).width + (t.color ? 16 : 0)));
    const gap = 8;
    const width = Math.ceil(widths.reduce((a, b) => a + b, 0) + gap * (tokens.length - 1) + 28);
    // A texture keeps the size it was first sent to the graphics card with.
    if (this.canvas.width !== width) {
      this.canvas.width = width;
      this.canvas.height = LABEL_PX;
      this.texture.dispose();
      this.texture = this.newTexture();
      this.sprite.material.map = this.texture;
      this.sprite.material.needsUpdate = true;
    }
    ctx.clearRect(0, 0, width, LABEL_PX);
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(13, 21, 36, .88)";
    ctx.beginPath();
    ctx.roundRect(1, 1, width - 2, LABEL_PX - 2, 20);
    ctx.fill();
    let x = 14;
    tokens.forEach((t, i) => {
      const w = widths[i]!;
      if (t.color) {
        ctx.fillStyle = ctx.strokeStyle = t.color;
        ctx.beginPath();
        ctx.roundRect(x + 2, 11, w - 4, LABEL_PX - 22, 10);
        ctx.lineWidth = 4;
        if (t.off) ctx.stroke();
        else ctx.fill();
      }
      ctx.fillStyle = t.color ? (t.off ? t.color : INK) : "#f4f8ff";
      ctx.fillText(t.text, x + w / 2, LABEL_PX / 2 + 2);
      x += w + gap;
    });
    this.texture.needsUpdate = true;
    this.wide = width / LABEL_PX;
    this.grow(this.grown);
  }
  grow(by: number): void {
    this.grown = by;
    this.sprite.scale.set(this.height * by * this.wide, this.height * by, 1);
  }
  dispose(): void {
    this.texture.dispose();
    this.sprite.material.dispose();
  }
}

const OPEN = "#4be38a";
const WALL_IN_RUN = 0.62;
const WALL_IN_EDITOR = 0.34;
const WALL_AT_REST = 0.05;

function starGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.12 : 0.26;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035);
}

export class CourseScene {
  readonly root = new THREE.Group();
  private pieces: Piece[] = [];
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.MeshLambertMaterial>();
  private readonly owned: Array<{ dispose(): void }> = [];
  private readonly signs: Sign[] = [];
  private grown = 1;
  private readonly ghost = new THREE.Group();
  private readonly ghostMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthTest: false });
  private readonly ring: THREE.Mesh;
  private readonly wires = new THREE.Group();
  private readonly wireMaterials = new Map<string, THREE.MeshBasicMaterial>();
  /** Points out where something could go. */
  private readonly beacons = new THREE.Group();
  private readonly beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xffd23f, depthTest: false, transparent: true });
  /** The way around a gate. */
  private readonly dots = new THREE.Group();
  private readonly dotMaterial = new THREE.MeshBasicMaterial({ color: 0xffa060, depthTest: false, transparent: true });
  private readonly checker: THREE.CanvasTexture;
  private course: Course | null = null;
  private editing = false;
  private selected: string | null = null;
  private solid: Set<string> | null = null;

  constructor(private readonly words: () => CourseWords) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 4;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = (i + Math.floor(i / 4)) % 2 ? "#141a26" : "#ffffff";
        ctx.fillRect(i % 4, Math.floor(i / 4), 1, 1);
      }
    }
    this.checker = new THREE.CanvasTexture(canvas);
    this.checker.magFilter = this.checker.minFilter = THREE.NearestFilter;
    this.checker.generateMipmaps = false;
    this.checker.colorSpace = THREE.SRGBColorSpace;
    this.ring = new THREE.Mesh(this.geo("ring"), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true }));
    this.ring.renderOrder = 14;
    this.ring.visible = false;
    this.ghost.visible = false;
    this.root.add(this.ring, this.wires, this.ghost, this.beacons, this.dots);
  }

  setCourse(course: Course | null, editing = false): void {
    this.course = course;
    this.editing = editing;
    for (const p of this.pieces) this.root.remove(p.group);
    for (const o of this.owned.splice(0)) o.dispose();
    this.signs.length = 0;
    this.solid = null;
    this.pieces = (course?.parts ?? []).map((part) => this.build(part));
    this.select(this.selected);
  }

  /** Put everything where it belongs. True while something is still on its way. */
  update(look: CourseLook, now: number): boolean {
    let moving = false;
    const grown = Math.max(1, Math.min(SIGN_GROWS, SIGN_PX / (0.32 * look.px)));
    if (Math.abs(grown - this.grown) > 0.02) for (const s of this.signs) s.grow(grown);
    this.grown = grown;
    for (const p of this.pieces) moving = p.update(look, now) || moving;
    for (const b of this.beacons.children) {
      b.children[0]!.scale.setScalar(1 + 0.14 * Math.sin(now / 240));
      b.children[1]!.position.y = 0.75 + 0.14 * Math.sin(now / 240);
    }
    return moving || this.beacons.children.length > 0;
  }

  /** Mark a part. Lines show what opens what: all of them faintly while building, those of the marked part clearly. */
  select(id: string | null): void {
    this.selected = id;
    const c = this.course;
    const part = c?.parts.find((p) => p.id === id) ?? null;
    this.ring.visible = !!part;
    if (part) this.ring.position.set(part.x, 0.06, part.z);
    this.wires.clear();
    if (!c || !this.editing) return;
    for (const lock of c.parts.filter(isLock)) {
      for (const by of lock.needs.by) {
        const key = c.parts.find((p) => p.id === by);
        if (!key) continue;
        const mine = part === key || part === lock;
        const line = new THREE.Mesh(this.geo("line"), this.wire(keyMark(c, by).color, mine ? 1 : part ? 0.15 : 0.5));
        const [dx, dz] = [lock.x - key.x, lock.z - key.z];
        line.position.set(key.x + dx / 2, 0.3, key.z + dz / 2);
        line.rotation.y = Math.atan2(-dz, dx);
        line.scale.set(Math.hypot(dx, dz), 1, mine ? 1.7 : 1);
        line.renderOrder = 13;
        this.wires.add(line);
      }
    }
  }

  private wire(color: string, opacity: number): THREE.MeshBasicMaterial {
    const key = `${color}|${opacity}`;
    let m = this.wireMaterials.get(key);
    if (!m) this.wireMaterials.set(key, (m = new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false })));
    return m;
  }

  /** Show where to tap next. Null when there is nothing to show. */
  point(tiles: readonly Tile[] | null): void {
    this.beacons.clear();
    for (const t of tiles ?? []) {
      const b = new THREE.Group();
      const ring = new THREE.Mesh(this.geo("ring"), this.beaconMaterial);
      ring.position.y = 0.07;
      const arrow = new THREE.Mesh(this.geo("arrow"), this.beaconMaterial);
      b.add(ring, arrow);
      for (const m of b.children) m.renderOrder = 16;
      b.position.set(t.x, 0, t.z);
      this.beacons.add(b);
    }
  }

  /** Dots along a way over the floor. */
  trail(tiles: readonly Tile[]): void {
    this.dots.clear();
    for (const t of tiles.slice(0, 200)) {
      const dot = new THREE.Mesh(this.geo("dot"), this.dotMaterial);
      dot.position.set(t.x, 0.08, t.z);
      dot.scale.setScalar(1.7);
      dot.renderOrder = 12;
      this.dots.add(dot);
    }
  }

  /** The part under a pointer: what is seen there, also where it stands up over the tiles behind it. */
  hit(ray: THREE.Raycaster): string | null {
    let best: { id: string; distance: number } | null = null;
    for (const { part, group } of this.pieces) {
      const [first] = ray.intersectObject(group, true).filter((h) => h.object.visible);
      // Something standing in a wall is easier to miss than the wall.
      const distance = (first?.distance ?? Infinity) + (part.kind === "wall" ? 1 : 0);
      if (first && distance < (best?.distance ?? Infinity)) best = { id: part.id, distance };
    }
    return best?.id ?? null;
  }

  /** Tiles a part would take, green or red. Null hides them. */
  aim(tiles: readonly Tile[] | null, ok = true): void {
    this.ghost.visible = !!tiles;
    if (!tiles) return;
    this.ghostMaterial.color.set(ok ? 0x4be38a : 0xff5d5d);
    while (this.ghost.children.length < tiles.length) {
      const m = new THREE.Mesh(this.geo("tile"), this.ghostMaterial);
      m.renderOrder = 15;
      this.ghost.add(m);
    }
    this.ghost.children.forEach((m: THREE.Object3D, i: number) => {
      const t = tiles[i];
      m.visible = !!t;
      if (t) m.position.set(t.x, 0.07, t.z);
    });
  }

  dispose(): void {
    this.setCourse(null);
    this.root.removeFromParent();
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.ghostMaterial.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.beaconMaterial.dispose();
    this.dotMaterial.dispose();
    for (const m of this.wireMaterials.values()) m.dispose();
    this.checker.dispose();
  }

  /* ---------------- models ---------------- */

  private geo(name: "tile" | "ring" | "plate" | "base" | "button" | "coin" | "post" | "wall" | "slab" | "dot" | "flag" | "tick" | "stand" | "line" | "arrow" | "brick"): THREE.BufferGeometry {
    const hit = this.geometries.get(name);
    if (hit) return hit;
    const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateX(-Math.PI / 2);
    const g =
      name === "tile" ? flat(new THREE.PlaneGeometry(0.92, 0.92))
      : name === "ring" ? flat(new THREE.RingGeometry(0.36, 0.45, 32))
      : name === "plate" ? new THREE.BoxGeometry(0.78, 0.12, 0.78)
      : name === "base" ? new THREE.BoxGeometry(0.9, 0.05, 0.9)
      : name === "button" ? new THREE.CylinderGeometry(0.24, 0.28, 0.16, 20)
      : name === "coin" ? starGeometry()
      : name === "line" ? new THREE.BoxGeometry(1, 0.05, 0.05)
      : name === "arrow" ? new THREE.ConeGeometry(0.17, 0.34, 4).rotateX(Math.PI)
      : name === "brick" ? new THREE.BoxGeometry(0.98, 1, 0.98).translate(0, 0.5, 0)
      : name === "post" ? new THREE.BoxGeometry(0.1, 1, 0.1).translate(0, 0.5, 0)
      : name === "wall" ? new THREE.BoxGeometry(0.8, 1, 0.8).translate(0, 0.5, 0)
      : name === "slab" ? new THREE.BoxGeometry(0.86, 0.1, 0.86)
      : name === "dot" ? flat(new THREE.CircleGeometry(0.07, 12))
      : name === "flag" ? new THREE.BoxGeometry(0.42, 0.28, 0.03).translate(0.21, 0, 0)
      : name === "tick" ? new THREE.BoxGeometry(0.07, 0.05, 0.14).translate(0, 0, 0.3)
      : new THREE.CylinderGeometry(0.05, 0.12, 0.7, 10).translate(0, 0.35, 0);
    this.geometries.set(name, g);
    return g;
  }

  private mat(color: string, glow = 0): THREE.MeshLambertMaterial {
    const key = `${color}|${glow}`;
    let m = this.materials.get(key);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color });
      if (glow) m.emissive.set(color).multiplyScalar(glow);
      this.materials.set(key, m);
    }
    return m;
  }

  private build(part: CoursePart): Piece {
    const group = new THREE.Group();
    group.position.set(part.x, 0, part.z);
    this.root.add(group);
    const add = (geo: Parameters<CourseScene["geo"]>[0], material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
      const m = new THREE.Mesh(this.geo(geo), material);
      m.position.set(x, y, z);
      group.add(m);
      return m;
    };
    const sign = (height: number, y: number): Sign => {
      const s = new Sign(height, y);
      s.grow(this.grown);
      this.signs.push(s);
      this.owned.push(s);
      group.add(s.sprite);
      return s;
    };
    const still = (): boolean => false;
    const piece = (update: Piece["update"]): Piece => ({ part, group, update });
    /** From here to there without a jump. */
    const slide = (from: number, ms: number): ((to: number, now: number) => number) => {
      let at = from;
      let last = 0;
      return (to, now) => {
        const step = Math.min(100, now - last) / ms;
        last = now;
        return (at = Math.abs(to - at) <= step ? to : at + Math.sign(to - at) * step);
      };
    };
    const course = this.course!;
    const needTokens = (n: Needs, look: CourseLook): Token[] => [
      // Hollow until it is on.
      ...n.by.map((id) => ({ text: keyMark(course, id).letter, color: keyMark(course, id).color, off: look.at !== null && !look.on.has(id) })),
      ...(n.score ? [{ text: look.at === null ? `★${n.score}` : `★${Math.min(look.score, n.score)}/${n.score}` }] : []),
    ];
    switch (part.kind) {
      case "spawn": {
        const color = TEAM_COLORS[part.team] ?? TEAM_COLORS[0];
        add("ring", this.mat(color, 0.5), 0, 0.035);
        for (let i = 0; i < 4; i++) add("tick", this.mat(color, 0.5), 0, 0.04).rotation.y = (i * Math.PI) / 2;
        if (this.editing) sign(0.3, 0.45).say([...(part.team ? [{ text: String(part.team), color }] : []), { text: this.words().start }]);
        return piece(still);
      }
      case "checkpoint": {
        const later = this.mat("#7c8aa3", 0.1);
        const next = this.mat("#ffc83d", 0.55);
        const taken = this.mat("#4be38a", 0.5);
        const ring = add("ring", later, 0, 0.035);
        add("post", this.mat("#e8edf6"), -0.36, 0, -0.36).scale.y = 1.15;
        const flag = add("flag", later, -0.31, 0.98, -0.36);
        const label = sign(0.32, 1.42);
        label.sprite.position.x = -0.15;
        label.sprite.position.z = -0.36;
        label.say([{ text: String(part.n) }]);
        return piece((look, now) => {
          const isNext = look.at !== null && look.step === part.n - 1;
          ring.material = flag.material = look.step >= part.n ? taken : isNext || look.at === null ? next : later;
          ring.scale.setScalar(isNext ? 1 + 0.08 * Math.sin(now / 220) : 1);
          return isNext;
        });
      }
      case "finish": {
        const mat = new THREE.MeshBasicMaterial({ map: this.checker });
        this.owned.push(mat);
        add("tile", mat, 0, 0.035);
        for (const x of [-0.42, 0.42]) add("post", this.mat("#f4f6fb"), x, 0, 0).scale.y = 0.88;
        const banner = add("base", mat, 0, 0.78, 0);
        banner.rotation.x = Math.PI / 2;
        banner.scale.set(1, 1, 0.25);
        const label = sign(0.34, 1.12);
        const ring = add("ring", this.mat("#ffc83d", 0.55), 0, 0.05);
        const steps = Math.max(0, ...course.parts.map((p) => (p.kind === "checkpoint" ? p.n : 0)));
        return piece((look, now) => {
          const open = look.at === null || meets(part.needs, look.on, look.score);
          // Now it is the finish that comes next.
          const next = look.at !== null && open && look.step >= steps;
          ring.visible = next;
          ring.scale.setScalar(1.15 + 0.1 * Math.sin(now / 220));
          label.say([{ text: this.words().finish }, ...(open && look.at !== null ? [] : needTokens(part.needs, look))]);
          return next;
        });
      }
      case "coin": {
        const coin = add("coin", this.mat(part.shared ? "#7fe7ff" : "#ffc42e", 0.35), 0, 0.42);
        coin.scale.setScalar(1.2 + Math.min(part.points, 20) / 40);
        const label = part.points > 1 ? sign(0.32, 0.9) : null;
        label?.say([{ text: `+${part.points}` }]);
        let gone = 0;
        return piece((look, now) => {
          const here = !look.taken.has(part.id);
          // Hops and shrinks once it has been taken.
          if (here) gone = 0;
          else if (!gone) gone = now;
          const f = here ? 0 : Math.min(1, (now - gone) / 260);
          group.visible = f < 1;
          group.scale.setScalar(1 - f * 0.9);
          group.position.y = Math.sin(f * Math.PI * 0.6) * 0.5;
          coin.rotation.y = look.at === null ? 0.5 : now / 500 + part.x;
          return !here && f < 1;
        });
      }
      case "plate": {
        const { color, letter } = keyMark(course, part.id);
        add("base", this.mat("#2b3850"), 0, 0.025);
        const top = add("plate", this.mat(color), 0, 0.1);
        const label = sign(0.32, 0.5);
        return piece((look) => {
          const n = look.plates[part.id] ?? 0;
          top.position.y = n ? 0.03 : 0.1;
          top.material = this.mat(color, n || look.on.has(part.id) ? 0.6 : 0);
          label.say([{ text: letter, color }, ...(part.people > 1 ? [{ text: `${n}/${part.people}` }] : [])]);
          return false;
        });
      }
      case "switch": {
        const { color, letter } = keyMark(course, part.id);
        add("base", this.mat("#2b3850"), 0, 0.025);
        const top = add("button", this.mat(color), 0, 0.12);
        sign(0.32, 0.5).say([{ text: letter, color }]);
        return piece((look) => {
          const on = look.on.has(part.id);
          top.position.y = on ? 0.05 : 0.12;
          top.material = this.mat(color, on ? 0.7 : 0);
          return false;
        });
      }
      case "timer": {
        const { color, letter } = keyMark(course, part.id);
        add("base", this.mat("#2b3850"), 0, 0.025);
        const lit = this.mat(color, 0.7);
        const dark = this.mat("#46536b");
        const ticks = Array.from({ length: 12 }, (_, i) => {
          const m = add("tick", dark, 0, 0.075);
          m.rotation.y = (-i * Math.PI) / 6;
          return m;
        });
        const label = sign(0.32, 0.45);
        return piece((look, now) => {
          const round = (part.on + part.off) * 1000;
          const at = look.at === null ? now % round : Math.max(0, look.at) % round;
          const runs = look.at !== null ? look.at >= 0 : this.editing;
          const on = runs && at < part.on * 1000;
          const left = on ? part.on * 1000 - at : round - at;
          const share = on ? left / (part.on * 1000) : 0;
          ticks.forEach((m, i) => (m.material = i < Math.ceil(share * 12) ? lit : dark));
          // Filled while it is on, hollow while it is off, and how long that lasts.
          label.say([{ text: letter, color, off: runs && !on }, ...(runs ? [{ text: String(Math.ceil(left / 1000)) }] : [])]);
          return runs;
        });
      }
      case "gate": {
        const frame = this.mat("#c9d3e6");
        const free = this.mat(OPEN, 0.5);
        const posts = [-0.43, 0.43].flatMap((x) => [-0.43, 0.43].map((z) => add("post", frame, x, 0, z)));
        const floor = add("tile", free, 0, 0.03);
        const by = part.needs.by[0];
        const mat = new THREE.MeshLambertMaterial({ color: by ? keyMark(course, by).color : "#ffc83d", transparent: true, opacity: 0.62, depthWrite: false });
        mat.emissive.copy(mat.color).multiplyScalar(0.3);
        this.owned.push(mat);
        const door = add("wall", mat);
        const label = sign(0.32, 1.3);
        const name = this.editing ? this.words().gate(part.id) : "";
        const move = slide(0.95, 220);
        const timed = this.editing && by !== undefined && part.needs.by.every((id) => course.parts.some((p) => p.id === id && p.kind === "timer"));
        return piece((look, now) => {
          const open = look.at !== null ? meets(part.needs, look.on, look.score) : timed ? meets({ ...part.needs, score: 0 }, look.on, 0) : part.needs.open;
          const height = move(open ? 0 : 0.95, now);
          label.say(open && look.at !== null ? [{ text: "✓", color: OPEN }] : [...(name ? [{ text: name }] : []), ...needTokens(part.needs, look)]);
          label.sprite.position.y = open ? 0.55 : 1.3;
          door.visible = height > 0;
          door.scale.y = Math.max(0.001, height);
          floor.visible = open;
          for (const p of posts) {
            p.scale.y = 0.18 + 0.84 * (height / 0.95);
            p.material = open ? free : frame;
          }
          return height !== (open ? 0 : 0.95);
        });
      }
      case "wall": {
        group.position.set(0, 0, 0);
        const solid = this.solid ??= wallKeys(course);
        const tiles = wallTiles(part).filter((t) => solid.has(tileKey(t)));
        const bricks = new THREE.InstancedMesh(this.geo("brick"), this.mat("#8d9bb8", 0.12), Math.max(1, tiles.length));
        const at = new THREE.Matrix4();
        tiles.forEach((t, i) => bricks.setMatrixAt(i, at.makeTranslation(t.x, 0, t.z)));
        bricks.count = tiles.length;
        bricks.frustumCulled = false;
        this.owned.push(bricks);
        group.add(bricks);
        const height = (look: CourseLook): number => (look.at !== null ? WALL_IN_RUN : this.editing ? WALL_IN_EDITOR : WALL_AT_REST);
        const move = slide(this.editing ? WALL_IN_EDITOR : WALL_AT_REST, 500);
        return piece((look, now) => (bricks.scale.y = move(height(look), now)) !== height(look));
      }
      case "platform": {
        const [, far] = partTiles(part) as [unknown, { x: number; z: number }];
        const dock = this.mat("#8fb4ff", 0.35);
        add("ring", dock, 0, 0.035);
        add("ring", dock, far.x - part.x, 0.035, far.z - part.z);
        const n = Math.abs(part.dx + part.dz) * 2;
        for (let i = 2; i < n - 1; i++) add("dot", dock, (part.dx * i) / n, 0.035, (part.dz * i) / n);
        const slab = add("slab", this.mat("#5d8cff", 0.25), 0, 0.02);
        return piece((look) => {
          const t = look.at === null || look.at < 0 ? 0 : platformAt(part, look.at).t;
          slab.position.set(part.dx * t, 0.02, part.dz * t);
          return false;
        });
      }
      case "counter": {
        add("stand", this.mat("#c9d3e6"));
        const label = sign(0.5, 1.05);
        return piece((look) => {
          label.say([{ text: look.counter(part.show) }]);
          return false;
        });
      }
    }
  }
}
