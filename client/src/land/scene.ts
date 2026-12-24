/** What the Land map draws on top of the room: zone borders, owner tags and the purchase preview. */
import * as THREE from "three";
import type { RevealedArea } from "../game/blockPhaseIn.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { BorderGlow, outline, type Edge } from "./borderGlow.js";
import { landOwnerHue, partsTiles, rectDepth, rectWidth, tilesToParts, type LandRect, type LandTile } from "./rules.js";
import type { LandZoneWire } from "./types.js";

const BORDER_WIDTH = 0.14;
const BORDER_Y = 0.05;
/** Tag height as a share of the view, so names stay readable when zoomed out, and its limits in tiles. */
const TAG_VIEW_SHARE = 0.055;
const TAG_MIN = 0.8;
const TAG_MAX = 2.2;
const TAG_PX = 96;

type ZoneView = { zone: LandZoneWire; group: THREE.Group; tag: THREE.Sprite; look: string; edges: Edge[]; colour: THREE.Color };

type Bar = readonly [x0: number, z0: number, x1: number, z1: number];

function barsGeometry(bars: readonly Bar[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const [ax, az, bx, bz] of bars) {
    pos.push(ax, 0, az, ax, 0, bz, bx, 0, bz, ax, 0, az, bx, 0, bz, bx, 0, az);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

function fillGeometry(parts: readonly LandRect[]): THREE.BufferGeometry {
  return barsGeometry(parts.map((p) => [p.minX - 0.5, p.minZ - 0.5, p.maxX + 0.5, p.maxZ + 0.5]));
}

/** Flat bars just inside the edges. */
function borderGeometry(edges: readonly Edge[], width = BORDER_WIDTH): THREE.BufferGeometry {
  return barsGeometry(edges.map((e) => [e.x0, e.z0, e.x1 + e.inX * width, e.z1 + e.inZ * width]));
}

/** A purchase being aimed: the whole selection, and the part of it that is for sale. */
export type LandGhost = { area: LandRect | null; tiles: readonly LandTile[]; paths: readonly LandTile[]; label: string };

export class LandScene {
  readonly root = new THREE.Group();
  /** Centre x and z, and radius, of the ground that has grown in. Nothing flat is drawn beyond it. */
  private readonly revealed = { value: new THREE.Vector3(0, 0, 0) };
  private readonly views = new Map<number, ZoneView>();
  private readonly glow = new BorderGlow();
  private readonly ghost = new THREE.Group();
  private readonly ghostFill = this.flat(0x21bca5, 0.45, 0.08);
  private readonly ghostPath = this.flat(0xffffff, 0.16, 0.06);
  private readonly ghostBorder = this.flat(0x21bca5, 1, 0.1);
  private readonly ghostArea = this.flat(0xffffff, 0.95, 0.09);
  private readonly held = this.flat(0xffffff, 0.22, 0.07);
  private readonly ghostLabel: THREE.Sprite;
  private readonly labelCanvas = document.createElement("canvas");
  private room: THREE.Object3D | null = null;
  private labelText = "";
  private namesOn = false;

  constructor(private readonly redraw: () => void) {
    // Zones span the map, so the ring of a room change cuts through them instead of showing them whole.
    this.root.userData.followsRoomWarp = true;
    this.cutAtRing(this.held.material);
    this.ghost.visible = false;
    this.ghostBorder.renderOrder = 21;
    this.ghostArea.renderOrder = 21;
    for (const m of [this.ghostBorder, this.ghostArea]) (m.material as THREE.Material).depthTest = false;
    this.labelCanvas.width = 384;
    this.labelCanvas.height = TAG_PX;
    const map = new THREE.CanvasTexture(this.labelCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.ghostLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
    this.ghostLabel.renderOrder = 22;
    this.ghost.add(this.ghostPath, this.ghostFill, this.ghostArea, this.ghostBorder, this.ghostLabel);
    this.root.add(this.held, this.ghost, this.glow.mesh);
  }

  private flat(color: number, opacity: number, y: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
    const m = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false })
    );
    m.position.y = y;
    m.frustumCulled = false;
    return m;
  }

  /** Draw `material` only where the ground has grown in. */
  private cutAtRing(material: THREE.Material): void {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uRevealed = this.revealed;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vGroundAt;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGroundAt = (modelMatrix * vec4(position, 1.0)).xz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uRevealed;\nvarying vec2 vGroundAt;")
        .replace(
          "#include <clipping_planes_fragment>",
          "if (distance(vGroundAt, uRevealed.xy) >= uRevealed.z) discard;\n#include <clipping_planes_fragment>"
        );
    };
    material.customProgramCacheKey = () => "land-cut-at-ring";
  }

  setZone(zone: LandZoneWire, mine: boolean): void {
    const look = JSON.stringify([zone.parts, zone.ownerName]);
    const old = this.views.get(zone.id);
    if (old?.look === look) {
      old.zone = zone;
      return;
    }
    if (old) this.dropView(old);
    const group = new THREE.Group();
    const colour = new THREE.Color().setHSL(landOwnerHue(zone.owner) / 360, 0.75, mine ? 0.7 : 0.6);
    const edges = outline(partsTiles(zone.parts));
    const border = new THREE.Mesh(
      borderGeometry(edges),
      new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide })
    );
    border.position.y = BORDER_Y;
    this.cutAtRing(border.material);
    const tag = this.makeTag(zone, `#${colour.getHexString()}`);
    tag.visible = this.namesOn;
    group.add(border, tag);
    this.root.add(group);
    this.views.set(zone.id, { zone, group, tag, look, edges, colour });
    this.redraw();
  }

  /** Light up a zone's border from where the player stepped in. */
  lightBorder(id: number, crossedAt: LandTile): void {
    const view = this.views.get(id);
    if (!view) return;
    this.glow.start(view.edges, crossedAt, view.colour, window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true);
    this.redraw();
  }

  /** Name plates on every zone. */
  showNames(on: boolean): void {
    if (on === this.namesOn) return;
    this.namesOn = on;
    for (const v of this.views.values()) v.tag.visible = on;
    this.redraw();
  }

  removeZone(id: number): void {
    const view = this.views.get(id);
    if (!view) return;
    this.dropView(view);
    this.views.delete(id);
    this.redraw();
  }

  clear(): void {
    for (const v of this.views.values()) this.dropView(v);
    this.views.clear();
    this.ghost.visible = false;
    this.glow.stop();
    this.setRoom(null);
    this.setHeld([]);
  }

  private dropView(v: ZoneView): void {
    this.root.remove(v.group);
    v.group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    v.tag.material.map?.dispose();
    v.tag.material.dispose();
  }

  /** Name plate: owner's identicon and name. */
  private makeTag(zone: LandZoneWire, edge: string): THREE.Sprite {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = `800 ${TAG_PX * 0.42}px Mulish, Muli, system-ui, sans-serif`;
    ctx.font = font;
    const textW = Math.min(ctx.measureText(zone.ownerName).width, TAG_PX * 6);
    canvas.height = TAG_PX;
    canvas.width = Math.ceil(TAG_PX * 1.05 + textW + TAG_PX * 0.4);
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(31,35,72,.92)";
    ctx.strokeStyle = edge;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(4, 4, canvas.width - 8, canvas.height - 8, TAG_PX / 2 - 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fillText(zone.ownerName, TAG_PX * 1.02, TAG_PX * 0.53, TAG_PX * 6);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
    tag.userData.aspect = canvas.width / canvas.height;
    // Hangs below the zone's near corner, so it covers path and never anyone's building.
    tag.center.set(0.5, 1.15);
    tag.renderOrder = 20;
    void identiconDataUrl(zone.owner).then((url) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, TAG_PX * 0.12, TAG_PX * 0.1, TAG_PX * 0.8, TAG_PX * 0.8);
        map.needsUpdate = true;
        this.redraw();
      };
      img.src = url;
    });
    return tag;
  }

  /** Each frame: keeps each tag at the corner nearest the camera, whichever way the view is turned. True while something moves. */
  update(camera: THREE.OrthographicCamera, nowMs: number, revealed: RevealedArea): boolean {
    this.revealed.value.set(revealed.x, revealed.z, Math.min(revealed.radius, 1e6));
    const viewHeight = (camera.top - camera.bottom) / camera.zoom;
    const size = Math.max(TAG_MIN, Math.min(TAG_MAX, viewHeight * TAG_VIEW_SHARE));
    const e = camera.matrixWorld.elements;
    // Column 2 of the camera matrix points from the scene to the viewer.
    const right = e[8]! >= 0;
    const near = e[10]! >= 0;
    for (const { zone, tag } of this.views.values()) {
      tag.scale.set(size * (tag.userData.aspect as number), size, 1);
      let best = -Infinity;
      for (const p of zone.parts) {
        const x = right ? p.maxX + 0.5 : p.minX - 0.5;
        const z = near ? p.maxZ + 0.5 : p.minZ - 0.5;
        const score = x * e[8]! + z * e[10]!;
        if (score > best) {
          best = score;
          tag.position.set(x, 0.1, z);
        }
      }
    }
    const label = size * 1.25;
    this.ghostLabel.scale.set((label * this.labelCanvas.width) / this.labelCanvas.height, label, 1);
    // Arriving inside a zone: its border lights up once the room is there, not over an empty screen.
    return revealed.radius === Infinity && this.glow.update(nowMs);
  }

  setGhost(g: LandGhost | null): void {
    this.ghost.visible = g !== null;
    if (g) {
      const swap = (m: THREE.Mesh, next: THREE.BufferGeometry): void => {
        m.geometry.dispose();
        m.geometry = next;
      };
      swap(this.ghostFill, fillGeometry(tilesToParts(g.tiles)));
      swap(this.ghostPath, fillGeometry(tilesToParts(g.paths)));
      swap(this.ghostBorder, borderGeometry(outline(g.tiles)));
      swap(this.ghostArea, borderGeometry(outline(g.area ? partsTiles([g.area]) : []), 0.22));
      this.setLabel(g);
    }
    this.redraw();
  }

  /** Show a room being placed, its corner at `at`. `ok`: it may stand there. */
  setRoom(model: THREE.Object3D | null, at: LandTile = { x: 0, z: 0 }, ok = true): void {
    if (model !== this.room) {
      if (this.room) this.root.remove(this.room);
      this.room?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
      this.room = model;
      if (model) this.root.add(model);
    }
    // The room shows its own floor.
    this.ghostFill.visible = !model;
    model?.position.set(at.x, 0, at.z);
    for (const m of [this.ghostArea, this.ghostBorder]) m.material.color.setHex(model && !ok ? 0xd94432 : m === this.ghostArea ? 0xffffff : 0x21bca5);
    this.redraw();
  }

  /** The price, right where the buyer is looking. */
  private setLabel(g: LandGhost): void {
    this.ghostLabel.visible = g.label !== "";
    if (!g.label) return;
    const parts = tilesToParts(g.tiles);
    const main = parts.reduce((a, b) => (rectWidth(b) * rectDepth(b) > rectWidth(a) * rectDepth(a) ? b : a));
    this.ghostLabel.position.set((main.minX + main.maxX) / 2, 0.2, (main.minZ + main.maxZ) / 2);
    if (g.label === this.labelText) return;
    this.labelText = g.label;
    const { width, height } = this.labelCanvas;
    const ctx = this.labelCanvas.getContext("2d")!;
    ctx.clearRect(0, 0, width, height);
    ctx.font = `800 ${TAG_PX * 0.46}px Mulish, Muli, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = Math.min(width - 8, ctx.measureText(g.label).width + TAG_PX * 0.7);
    ctx.fillStyle = "rgba(31,35,72,.94)";
    ctx.beginPath();
    ctx.roundRect((width - w) / 2, 8, w, height - 16, (height - 16) / 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(g.label, width / 2, height * 0.53, w - 20);
    this.ghostLabel.material.map!.needsUpdate = true;
  }

  /** Land someone is paying for right now. */
  setHeld(parts: readonly LandRect[]): void {
    this.held.geometry.dispose();
    this.held.geometry = fillGeometry(parts);
    this.redraw();
  }
}
