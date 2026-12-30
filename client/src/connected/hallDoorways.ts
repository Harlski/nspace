/**
 * The doorways of the Experience Hall: for each game a pane in its color between two lamps, light that
 * runs toward it, sparks that rise from it, and a sign with its name and who waits there. The floor of
 * the hall glows softly, most of all around the player.
 */
import * as THREE from "three";
import type { Game } from "../game/Game.js";
import { Sign, tilePx } from "./sign.js";
import { getRoomBaseBounds } from "../game/roomLayouts.js";
import { EXPERIENCE_HALL_ROOM_ID, GAME_COLORS, type HallDoorway, type HallGameId } from "./hallTypes.js";

const SIGN_HEIGHT = 0.5;
/** A sign is at least this high on screen, up to twice its size. */
const SIGN_PX = 22;

/** So many tiles in front of a doorway have its color (`hallWith` on the server). */
const PATH = 3;
const SPARKS = 16;

const FLAT_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
/** Waves that rise, and a bright rim. */
const PANE_FRAGMENT = /* glsl */ `
varying vec2 vUv; uniform vec3 uColor; uniform float uTime;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float rim = smoothstep(0.62, 1.0, max(abs(p.x), abs(p.y)));
  float wave = 0.5 + 0.5 * sin(p.y * 7.0 - uTime * 2.4 + sin(p.x * 3.0 + uTime * 0.9) * 1.2);
  gl_FragColor = vec4(mix(uColor, vec3(1.0), rim * 0.5 + wave * wave * 0.35), 0.6 + rim * 0.3);
  #include <colorspace_fragment>
}
`;
/** Arrows on the floor, one per tile, that run toward the doorway and fade in on the way. */
const PATH_FRAGMENT = /* glsl */ `
varying vec2 vUv; uniform vec3 uColor; uniform float uTime;
void main() {
  float at = vUv.y * ${PATH.toFixed(1)};
  float arrow = fract(at + abs(vUv.x - 0.5) * 0.9 - uTime * 0.8);
  float line = smoothstep(0.0, 0.12, arrow) * smoothstep(0.42, 0.26, arrow);
  float sides = smoothstep(0.5, 0.4, abs(vUv.x - 0.5));
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.75), line * sides * smoothstep(0.0, 1.2, at) * 0.8);
  #include <colorspace_fragment>
}
`;
/** Each tile glows in its own time, and those around the player light up. */
const FLOOR_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() { vec4 world = modelMatrix * vec4(position, 1.0); vAt = world.xz; gl_Position = projectionMatrix * viewMatrix * world; }
`;
const FLOOR_FRAGMENT = /* glsl */ `
varying vec2 vAt; uniform vec2 uMe; uniform float uTime;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 tile = floor(vAt + 0.5);
  float h = hash(tile);
  vec2 d = abs(vAt - tile);
  float inside = smoothstep(0.47, 0.4, max(d.x, d.y));
  float slow = pow(0.5 + 0.5 * sin(uTime * (0.5 + h * 0.6) + h * 40.0), 4.0);
  float near = smoothstep(2.1, 0.3, length(tile - uMe));
  vec3 c = mix(mix(vec3(0.78, 0.56, 1.0), vec3(1.0, 0.6, 0.92), step(0.4, h)), vec3(0.55, 0.92, 1.0), step(0.75, h));
  gl_FragColor = vec4(c, inside * max(slow * 0.34, near * 0.6));
  #include <colorspace_fragment>
}
`;
/** The light around a lamp. */
const LAMP_VERTEX = /* glsl */ `
uniform float uTilePx;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // In front of the lamp itself.
  gl_Position.z -= 0.002;
  gl_PointSize = uTilePx * 2.4;
}
`;
const LAMP_FRAGMENT = /* glsl */ `
uniform float uTime;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float light = pow(max(0.0, 1.0 - d), 2.2);
  gl_FragColor = vec4(1.0, 0.82, 0.45, light * (0.75 + 0.1 * sin(uTime * 1.7)));
}
`;
const SPARK_VERTEX = /* glsl */ `
attribute vec3 aSeed; uniform float uTime; uniform float uTilePx;
varying float vShown;
void main() {
  float up = fract(aSeed.x + uTime * (0.1 + aSeed.y * 0.12));
  vec3 p = vec3((aSeed.z - 0.5) * 1.1 + sin(uTime * 0.8 + aSeed.x * 40.0) * 0.08, 0.1 + up * 2.6, 0.55 + aSeed.y * 0.5);
  vShown = sin(up * 3.1416);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uTilePx * (0.07 + aSeed.y * 0.07);
}
`;
const SPARK_FRAGMENT = /* glsl */ `
uniform vec3 uColor; varying float vShown;
void main() {
  vec2 d = abs(gl_PointCoord - 0.5);
  if (d.x + d.y > 0.5) discard;
  gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.6), vShown);
  #include <colorspace_fragment>
}
`;

function sparks(): THREE.BufferGeometry {
  const seeds = Float32Array.from({ length: SPARKS * 3 }, (_, i) => (Math.sin(i * 127.1 + 11.7) * 43758.5453) % 1).map(Math.abs);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 3));
  // Never read, but the number of points comes from it.
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
  return geometry;
}

export class HallDoorways {
  private readonly root = new THREE.Group();
  private readonly pane = new THREE.PlaneGeometry(0.98, 1.94).translate(0, 0.99, 0.48);
  private readonly path = new THREE.PlaneGeometry(1, PATH).rotateX(-Math.PI / 2).translate(0, 0.035, PATH / 2 + 0.5);
  private readonly sparks = sparks();
  private readonly lamps = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([-1, 2.3, 0, 1, 2.3, 0], 3));
  private readonly me = { value: new THREE.Vector2() };
  private readonly floor: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly time = { value: 0 };
  private readonly tilePx = { value: 1 };
  private doors: Array<{ door: HallDoorway; group: THREE.Group; target: THREE.Mesh; sign: Sign; materials: THREE.Material[] }> = [];
  private grown = 0;
  private readonly ray = new THREE.Raycaster();
  private shown = false;

  /** `again`: somebody clicks the door in which they stand. */
  constructor(private readonly game: Game, private readonly again: (id: HallGameId) => void) {
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({ uniforms: { uTime: this.time, uMe: this.me }, vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT, transparent: true, depthWrite: false })
    );
    this.root.add(this.floor);
  }

  set(doorways: readonly HallDoorway[]): void {
    if (JSON.stringify(doorways) === JSON.stringify(this.doors.map((d) => d.door))) return;
    this.clear();
    for (const door of doorways) {
      const uniforms = { uColor: { value: new THREE.Color(GAME_COLORS[door.game]) }, uTime: this.time, uTilePx: this.tilePx };
      const material = (vertexShader: string, fragmentShader: string): THREE.ShaderMaterial =>
        new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      const pane = material(FLAT_VERTEX, PANE_FRAGMENT);
      const path = material(FLAT_VERTEX, PATH_FRAGMENT);
      const spark = material(SPARK_VERTEX, SPARK_FRAGMENT);
      const lamp = material(LAMP_VERTEX, LAMP_FRAGMENT);
      lamp.blending = THREE.AdditiveBlending;
      const rising = new THREE.Points(this.sparks, spark);
      // They move far away from where the geometry says they are.
      rising.frustumCulled = false;
      // Above the lamps.
      const sign = new Sign(SIGN_HEIGHT, 3.1);
      const group = new THREE.Group();
      group.position.set(door.at.x, 0, door.at.z);
      // Its front is toward the hall.
      group.rotation.y = Math.atan2(door.front.x - door.at.x, door.front.z - door.at.z);
      const target = new THREE.Mesh(this.pane, pane);
      group.add(target, new THREE.Mesh(this.path, path), rising, new THREE.Points(this.lamps, lamp), sign.sprite);
      this.root.add(group);
      this.doors.push({ door, group, target, sign, materials: [pane, path, spark, lamp] });
    }
    this.grown = 0;
  }

  say(text: (game: HallGameId) => { name: string; live: string }): void {
    for (const { door, sign } of this.doors) {
      const { name, live } = text(door.game);
      sign.say([{ text: name }, ...(live ? [{ text: live, color: "#ffd367" }] : [])]);
    }
  }

  /** Only while the hall is on screen. */
  show(on: boolean): void {
    on &&= this.doors.length > 0;
    if (on !== this.shown) this.game.setDoors((this.shown = on) ? this : null);
    if (!on) {
      this.root.removeFromParent();
      return;
    }
    const view = this.game.overlayView();
    if (!this.root.parent) {
      view.scene.add(this.root);
      const b = getRoomBaseBounds(EXPERIENCE_HALL_ROOM_ID);
      this.floor.scale.set(b.maxX - b.minX + 1, 1, b.maxZ - b.minZ + 1);
      this.floor.position.set((b.minX + b.maxX) / 2, 0.02, (b.minZ + b.maxZ) / 2);
    }
    const me = this.game.getSelfPosition();
    if (me) this.me.value.set(me.x, me.z);
    this.root.visible = !this.game.isRoomHeld() && !this.game.isRoomChangePending();
    const { top, bottom, zoom } = view.camera;
    this.tilePx.value = (view.bufferHeight * zoom) / (top - bottom);
    if (!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      this.time.value = (performance.now() / 1000) % 3600;
      view.requestAmbientFrame();
    }
    const grown = Math.max(1, Math.min(2, SIGN_PX / (SIGN_HEIGHT * tilePx(this.game))));
    if (Math.abs(grown - this.grown) < 0.02) return;
    this.grown = grown;
    for (const { sign } of this.doors) sign.grow(grown);
    this.game.requestRenderFor(200);
  }

  /** The game whose doorway is on this tile. */
  at(tile: { x: number; z: number } | null): HallGameId | null {
    if (!tile || this.game.getRoomId() !== EXPERIENCE_HALL_ROOM_ID) return null;
    return this.doors.find(({ door }) => door.at.x === tile.x && door.at.z === tile.z)?.door.game ?? null;
  }

  /** A click on the light, the lamps or the sign of a door means the door, not the floor far behind it. */
  tileAt(clientX: number, clientY: number): { x: number; z: number } | null {
    if (this.game.getRoomId() !== EXPERIENCE_HALL_ROOM_ID) return null;
    const { camera } = this.game.overlayView();
    const box = this.game.canvasRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), camera);
    const hits = this.doors.flatMap(({ door, target, sign }) => this.ray.intersectObjects([target, sign.sprite], false).map((hit) => ({ door, far: hit.distance })));
    return hits.sort((a, b) => a.far - b.far)[0]?.door.at ?? null;
  }

  isDoor(x: number, z: number): boolean {
    return !!this.at({ x, z });
  }

  here(): void {
    const me = this.game.getSelfPosition();
    const id = me && this.at({ x: Math.round(me.x), z: Math.round(me.z) });
    if (id) this.again(id);
  }

  private clear(): void {
    for (const { group, sign, materials } of this.doors) {
      group.removeFromParent();
      sign.dispose();
      for (const m of materials) m.dispose();
    }
    this.doors = [];
  }

  dispose(): void {
    if (this.shown) this.game.setDoors(null);
    this.clear();
    this.root.removeFromParent();
    this.pane.dispose();
    this.path.dispose();
    this.sparks.dispose();
    this.lamps.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
  }
}
