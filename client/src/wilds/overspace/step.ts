/**
 * The tile to stand on to leave. The portal hangs over it, and from this angle its mouth covers the
 * tile behind: so the tile itself is lit in full colour, and light rises from its edges to the mouth.
 */
import * as THREE from "three";
import { clamp01, lerp, smooth } from "./kit.js";
import { PORTAL_REST, type LaunchPose } from "./launch.js";
import { BEHIND, IN_FRONT, RADIUS, type PortalColors } from "./portal.js";

/** Just over the floor and the game's own tile outline. */
const LIE = 0.05;
const WALL = 1.05;
const RINGS = 3;
const RING_MS = 2100;

/**
 * The tile from above: an edge that shows on light floors as well as dark ones, the colour of the
 * portal, and its mouth drawn on the ground.
 */
function face(c: PortalColors): THREE.CanvasTexture {
  const n = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const g = canvas.getContext("2d")!;
  const deep = `#${new THREE.Color(c.light).multiplyScalar(0.45).getHexString()}`;
  [deep, "#ffffff", c.light].forEach((color, i) => {
    g.fillStyle = color;
    g.fillRect(n * 0.055 * i, n * 0.055 * i, n * (1 - 0.11 * i), n * (1 - 0.11 * i));
  });
  g.strokeStyle = "#ffffff";
  g.lineWidth = n * 0.035;
  g.beginPath();
  g.arc(n / 2, n / 2, n * 0.29, 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 0.28;
  g.fillStyle = "#ffffff";
  g.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A sheet of light: full at the bottom, gone at the top. */
function glowSheet(color: THREE.Color, width: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 1, 6);
  geo.translate(0, height / 2, 0);
  const pos = geo.getAttribute("position");
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - pos.getY(i) / height;
    color.toArray(rgba, i * 4);
    rgba[i * 4 + 3] = k * k;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(rgba, 4));
  return geo;
}

export class Step {
  readonly group = new THREE.Group();
  private readonly tile: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly sides: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; near: boolean }[] = [];
  private readonly rings: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>[];
  /** 0..1: somebody stands on it. */
  private on = 0;

  constructor(colors: PortalColors) {
    const light = new THREE.Color(colors.light);
    this.tile = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: face(colors) }));
    this.tile.rotation.x = -Math.PI / 2;
    this.tile.position.y = LIE;
    this.group.add(this.tile);

    const sheet = glowSheet(light, 1, WALL);
    // The camera looks from +x +z: those two sides are in front of whoever stands here.
    for (const [x, z, near] of [[0.5, 0, true], [0, 0.5, true], [-0.5, 0, false], [0, -0.5, false]] as const) {
      const mesh = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      mesh.position.set(x, LIE, z);
      mesh.rotation.y = x !== 0 ? Math.PI / 2 : 0;
      mesh.renderOrder = near ? IN_FRONT : BEHIND;
      this.sides.push({ mesh, near });
      this.group.add(mesh);
    }

    const ring = new THREE.TorusGeometry(RADIUS, 0.028, 6, 32);
    ring.rotateX(Math.PI / 2);
    this.rings = Array.from({ length: RINGS }, () => {
      const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: light, transparent: true, depthWrite: false }));
      m.renderOrder = BEHIND;
      this.group.add(m);
      return m;
    });
  }

  /** `stoodOn`: the local player is here and can leave. */
  update(nowMs: number, dt: number, pose: LaunchPose, stoodOn: boolean, calm: boolean): void {
    this.on += ((stoodOn ? 1 : 0) - this.on) * Math.min(1, dt * 8);
    // Once the portal has come down there is nothing left to point at.
    const idle = clamp01(pose.mouthY / PORTAL_REST);
    const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(nowMs * 0.0035);
    this.tile.material.color.setScalar(lerp(0.9 + 0.1 * beat, 1, this.on));
    const strong = idle * lerp(0.65 + 0.25 * beat, 1, this.on);
    const tall = lerp(0.85 + 0.15 * beat, 1.25, this.on);
    for (const { mesh, near } of this.sides) {
      // Thin in front, so that the edge of the tile shows all the way round.
      mesh.material.opacity = strong * (near ? 0.35 : 1);
      mesh.scale.y = tall;
    }
    this.rings.forEach((r, i) => {
      const k = ((calm ? 0 : nowMs / RING_MS) + i / RINGS) % 1;
      r.position.y = LIE + k * (PORTAL_REST - LIE);
      r.material.opacity = idle * 0.9 * smooth(k / 0.15) * smooth((1 - k) / 0.2);
    });
  }
}
