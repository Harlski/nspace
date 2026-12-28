/** What hangs in a home: the photo, the trophies, the souvenirs and the guestbook. Only to look at. */
import * as THREE from "three";
import type { HomeDisplayKind, HomeHereWire } from "./homesTypes.js";
import type { Game } from "../game/Game.js";
import { placedBlockHeight } from "../game/placedBlockInstancing.js";
import { drawScene } from "./homesScene.js";

const WOOD = 0x7a4f32;
const DARK_WOOD = 0x4d3222;
const GOLD = 0xf2b92d;
const SILVER = 0xcfd6e2;
const BRONZE = 0xc98349;
const SOUVENIR_COLORS = [0x65b7e8, 0xe87d8a, 0x7fcf8b, 0xc59af0, 0xf0a65f, 0x66d1c4];
const FRAME = { w: 1.62, h: 1.14, y: 1.02 };
/** From the middle of the tile to the wall behind it. */
const TO_WALL = 0.5;
const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;

const mat = (color: number, glow = 0): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });

function mesh(g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
}
const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh =>
  mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

function photoModel(home: HomeHereWire, me: CanvasImageSource | null): THREE.Group {
  const g = new THREE.Group();
  g.add(box(FRAME.w, FRAME.h, 0.07, mat(DARK_WOOD), 0, FRAME.y, 0.035));
  g.add(box(FRAME.w - 0.1, FRAME.h - 0.1, 0.02, mat(0xf4efe4), 0, FRAME.y, 0.075));
  if (home.photo) {
    const canvas = document.createElement("canvas");
    drawScene(canvas, home.photo.scene, { width: 512, height: 340, pixelRatio: 1, background: "#1c2c4a", me });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    g.add(
      mesh(
        new THREE.PlaneGeometry(FRAME.w - 0.22, FRAME.h - 0.22),
        new THREE.MeshBasicMaterial({ map }),
        0,
        FRAME.y,
        0.09
      )
    );
  }
  return g;
}

function board(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.62, 0.07, 0.36, mat(WOOD), 0, 1.02, 0.18), box(1.62, 0.14, 0.05, mat(DARK_WOOD), 0, 0.94, 0.025));
  return g;
}

/** Evenly on the shelf, the first one in the middle. */
function along(i: number, n: number): number {
  const side = i % 2 ? 1 : -1;
  const order = Math.ceil(i / 2) * side + (n % 2 ? 0 : 0.5);
  return order * Math.min(0.32, 1.4 / Math.max(1, n));
}

function trophiesModel(home: HomeHereWire): THREE.Group {
  const g = board();
  home.trophies.forEach((t, i) => {
    const m = mat(t.points >= 50 ? GOLD : t.points >= 25 ? SILVER : BRONZE, 0.25);
    const x = along(i, home.trophies.length);
    const cup = new THREE.Group();
    cup.add(
      box(0.16, 0.07, 0.16, mat(0x2b2f45), 0, 0.035, 0),
      mesh(new THREE.CylinderGeometry(0.02, 0.045, 0.1, 10), m, 0, 0.12, 0),
      mesh(new THREE.CylinderGeometry(0.11, 0.045, 0.17, 14), m, 0, 0.25, 0),
      mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 14), m, -0.105, 0.265, 0),
      mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 14), m, 0.105, 0.265, 0)
    );
    cup.position.set(x, 1.055, 0.19);
    cup.scale.setScalar(i === 0 ? 1.25 : 1);
    g.add(cup);
  });
  return g;
}

function souvenirsModel(home: HomeHereWire): THREE.Group {
  const g = board();
  home.souvenirs.forEach((s, i) => {
    const hash = [...s.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
    const m = mat(SOUVENIR_COLORS[hash % SOUVENIR_COLORS.length]!, 0.2);
    const item = new THREE.Group();
    if (s.kind === "key") {
      const gold = mat(GOLD, 0.25);
      item.add(
        box(0.18, 0.05, 0.14, m, 0, 0.025, 0),
        mesh(new THREE.TorusGeometry(0.06, 0.02, 8, 18), gold, 0, 0.33, 0),
        box(0.03, 0.22, 0.03, gold, 0, 0.16, 0),
        box(0.08, 0.03, 0.03, gold, 0.045, 0.1, 0),
        box(0.06, 0.03, 0.03, gold, 0.035, 0.16, 0)
      );
    } else {
      item.add(
        box(0.16, 0.05, 0.14, mat(0x2b2f45), 0, 0.025, 0),
        mesh(new THREE.OctahedronGeometry(0.12), m, 0, 0.19, 0)
      );
    }
    item.position.set(along(i, home.souvenirs.length), 1.055, 0.19);
    g.add(item);
  });
  return g;
}

/** Lies on the block of its tile, or on a stand of its own. */
function bookModel(blockTop: number): THREE.Group {
  const g = new THREE.Group();
  const top = blockTop || 0.62;
  if (!blockTop) {
    g.add(box(0.42, 0.05, 0.36, mat(WOOD), 0, top - 0.02, 0), box(0.09, top, 0.09, mat(DARK_WOOD), 0, top / 2, 0));
    g.add(box(0.34, 0.05, 0.3, mat(DARK_WOOD), 0, 0.035, 0));
  }
  const book = new THREE.Group();
  book.add(box(0.6, 0.03, 0.42, mat(0x9c3b3f), 0, 0, 0));
  for (const side of [-1, 1]) {
    const page = box(0.27, 0.035, 0.36, mat(0xfbf6e9, 0.25), side * 0.137, 0.035, 0);
    page.rotation.z = side * 0.09;
    book.add(page);
    for (const z of [-0.1, -0.03, 0.04]) {
      const line = box(0.18, 0.004, 0.012, mat(0x8c97b5), side * 0.137, 0.056, z);
      line.rotation.z = side * 0.09;
      book.add(line);
    }
  }
  book.add(box(0.03, 0.006, 0.3, mat(GOLD, 0.3), 0.02, 0.057, 0.1));
  book.position.y = top + 0.1;
  book.rotation.x = 0.35;
  g.add(book);
  return g;
}

function free(o: THREE.Object3D): void {
  o.removeFromParent();
  o.traverse((child: THREE.Object3D) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    const m = child.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.dispose();
  });
}

export class HomeDisplays {
  private readonly root = new THREE.Group();
  private models: { kind: HomeDisplayKind; x: number; z: number; dir: number; model: THREE.Group }[] = [];
  private home: HomeHereWire | null = null;
  private blocks = "";
  private shown = false;
  private down: { id: number; x: number; y: number; at: number } | null = null;
  private readonly unhook: () => void;

  constructor(
    private readonly game: Game,
    private readonly clicked: (kind: HomeDisplayKind) => void
  ) {
    this.root.userData.skipBlockPickAndBounds = true;
    this.unhook = game.addFrameHook(() => this.frame());
    window.addEventListener("pointerdown", this.onDown, true);
    window.addEventListener("pointerup", this.onUp, true);
  }

  show(home: HomeHereWire | null, me: CanvasImageSource | null): void {
    if (home?.roomId !== this.home?.roomId) this.shown = false;
    this.home = home;
    this.build(me);
    this.game.requestRenderFor(200);
  }

  private build(me: CanvasImageSource | null): void {
    for (const m of this.models) free(m.model);
    this.models = [];
    this.blocks = "";
    const home = this.home;
    if (!home) return void this.root.removeFromParent();
    for (const [kind, spot] of Object.entries(home.displays) as [HomeDisplayKind, { x: number; z: number; dir: number }][]) {
      const under = this.game.getPlacedAt(spot.x, spot.z, 0);
      const model =
        kind === "photo"
          ? photoModel(home, me)
          : kind === "trophies"
            ? trophiesModel(home)
            : kind === "souvenirs"
              ? souvenirsModel(home)
              : bookModel(under && !under.die ? placedBlockHeight(under) : 0);
      const [dx, dz] = STEPS[spot.dir as 0 | 1 | 2 | 3] ?? STEPS[1];
      const back = kind === "book" ? 0 : TO_WALL;
      model.position.set(spot.x - dx * back, 0, spot.z - dz * back);
      model.rotation.y = Math.atan2(dx, dz);
      model.traverse((o: THREE.Object3D) => (o.userData.skipBlockPickAndBounds = true));
      this.models.push({ kind, ...spot, model });
      this.root.add(model);
    }
  }

  private frame(): boolean {
    const home = this.home;
    if (!home) return false;
    const v = this.game.overlayView();
    // New blocks grow in first; then the walls are there to hang something on.
    this.shown = v.roomId === home.roomId && !v.warp && (this.shown || v.settled);
    this.root.visible = this.shown;
    if (!this.shown) return false;
    if (this.root.parent !== v.scene) v.scene.add(this.root);
    if (v.blocksSig !== this.blocks) {
      this.blocks = v.blocksSig;
      for (const m of this.models) {
        const [dx, dz] = STEPS[m.dir as 0 | 1 | 2 | 3] ?? STEPS[1];
        m.model.visible =
          m.kind === "book" || [0, 1].every((y) => !!this.game.getPlacedAt(m.x - dx, m.z - dz, y));
      }
    }
    return false;
  }

  private readonly onDown = (e: PointerEvent): void => {
    this.down = this.down ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
  };

  /** A tap, not a pan or a pinch, on the game itself. */
  private readonly onUp = (e: PointerEvent): void => {
    const d = this.down;
    this.down = null;
    if (!d || !this.shown || this.game.getBuildMode() || d.id !== e.pointerId) return;
    if (!(e.target instanceof HTMLCanvasElement) || e.target.height !== this.game.overlayView().bufferHeight) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || performance.now() - d.at > 500) return;
    const ray = this.game.pickRayAt(e.clientX, e.clientY);
    if (!ray) return;
    const seen = this.models.filter((m) => m.model.visible);
    const hit = ray.intersectObjects(seen.map((m) => m.model), true)[0];
    for (let o = hit?.object ?? null; o; o = o.parent) {
      const found = seen.find((m) => m.model === o);
      if (found) return this.clicked(found.kind);
    }
  };

  dispose(): void {
    this.unhook();
    window.removeEventListener("pointerdown", this.onDown, true);
    window.removeEventListener("pointerup", this.onUp, true);
    this.show(null, null);
  }
}
