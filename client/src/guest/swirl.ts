/**
 * What the gateway of the Arcade looks like: a floor of small hexagons with light in it, inside a golden edge. They come
 * loose, one after the other, and wind their way up. It looks the same from every side, as players turn the room.
 */
import * as THREE from "three";

/** From the middle to a corner: the edge reaches over the four tiles from wall to wall. */
const R = 2.75;
const HIGH = 4.8;
const ARMS = 3;
const EACH = 15;
const RISE_S = 15;
const STONE = 0x5a5fc0;
const GOLD = 0xf4b73f;
const PALE = 0xffe3a3;

/** Lit like the blocks around it; `glow` lets it shine a little by itself. */
const solid = (color: number, glow = 0): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, flatShading: true, emissive: new THREE.Color(GOLD).multiplyScalar(glow) });

/** Light that everything behind it can be seen through. `body` sets `a`; `vAt` is the place in the shape. */
const light = (color: number, body: string): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uNear: { value: 0 } },
    vertexShader: "varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec3 vAt; uniform vec3 uColor; uniform float uTime; uniform float uNear;
      void main() { float a = 0.0; ${body} gl_FragColor = vec4(uColor, clamp(a, 0.0, 1.0));\n#include <colorspace_fragment>\n }`,
  });

/** A hexagon with a corner on the left and on the right. */
function hexagon<T extends THREE.Path>(path: T, r: number): T {
  path.moveTo(r, 0);
  for (let i = 1; i < 6; i++) path.lineTo(Math.cos((i * Math.PI) / 3) * r, Math.sin((i * Math.PI) / 3) * r);
  path.closePath();
  return path;
}

export class Swirl {
  readonly root = new THREE.Group();
  /** The sign with where it leads goes here. */
  readonly signAt = HIGH + 0.7;
  /** Pressing this means the gateway. It is never drawn. */
  readonly press = new THREE.Mesh(new THREE.CylinderGeometry(R, R, HIGH, 6).translate(0, HIGH / 2, 0), new THREE.MeshBasicMaterial());
  private readonly comb = light(0xffcf70, `
    // The nearest middle of a hexagon, out of two grids that lie over each other.
    vec2 p = vAt.xz / 0.62;
    vec2 s = vec2(1.7320508, 1.0);
    vec2 g1 = p - s * floor(p / s + 0.5);
    vec2 g2 = p - s * (floor(p / s) + 0.5);
    vec2 g = dot(g1, g1) < dot(g2, g2) ? g1 : g2;
    vec2 at = p - g;
    vec2 q = abs(g);
    float inside = 0.5 - max(q.y, q.x * 0.8660254 + q.y * 0.5);
    float turn = atan(at.y, at.x) / 6.2831853;
    float wave = fract(turn * 3.0 + length(at) * 0.16 + uTime * 0.2);
    a = 0.18 + (0.5 + 0.2 * uNear) * smoothstep(0.55, 1.0, wave);
    a *= 0.3 + 0.7 * smoothstep(0.03, 0.06, inside);`);
  private readonly glow = light(0xffd98a, "a = (0.26 + 0.16 * uNear) * pow(1.0 - vAt.y, 1.8);");
  private readonly chips = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.33, 0.33, 0.12, 6), solid(0xffffff, 0.28), ARMS * EACH);

  constructor() {
    const edge = hexagon(new THREE.Shape(), R + 0.28);
    edge.holes.push(hexagon(new THREE.Path(), R + 0.02));
    const rim = new THREE.ExtrudeGeometry(edge, { depth: 0.08, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 1 });
    // Behind the tiles the room ends: it needs a floor of its own there.
    const base = new THREE.CylinderGeometry(R + 0.55, R + 0.2, 0.55, 6).rotateY(Math.PI / 6).translate(0, -0.29, 0);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 6, 1, true).rotateY(Math.PI / 6).translate(0, 0.5, 0), this.glow);
    beam.scale.y = HIGH;
    const [gold, pale] = [new THREE.Color(GOLD), new THREE.Color(PALE)];
    for (let i = 0; i < this.chips.count; i++) this.chips.setColorAt(i, i % 4 === 3 ? pale : gold);
    this.chips.frustumCulled = false;
    this.press.visible = false;
    this.root.add(
      new THREE.Mesh(base, solid(STONE)),
      new THREE.Mesh(rim.translate(0, 0, -0.04).rotateX(-Math.PI / 2), solid(GOLD, 0.3)),
      new THREE.Mesh(new THREE.CircleGeometry(R, 6).rotateX(-Math.PI / 2).translate(0, 0.03, 0), this.comb),
      beam, this.chips, this.press
    );
  }

  /** `now` in seconds. `near`: 0 to 1, how close the player is. */
  frame(now: number, near: number): void {
    for (const { uniforms } of [this.comb, this.glow]) {
      uniforms.uTime!.value = now;
      uniforms.uNear!.value = near;
    }
    for (let i = 0; i < this.chips.count; i++) {
      const k = (now / RISE_S + Math.floor(i / ARMS) / EACH) % 1;
      const a = ((i % ARMS) / ARMS + k * 0.85) * Math.PI * 2;
      const r = (R - 0.45) * (1 - 0.62 * k * k);
      const size = Math.min(1, k * 9) * Math.min(1, (1 - k) * 3) * (1 - 0.35 * k);
      TURN.setFromEuler(TILT.set(0.35 * Math.sin(a), -a, 0.35 * Math.cos(a)));
      this.chips.setMatrixAt(i, M.compose(AT.set(Math.cos(a) * r, 0.12 + Math.pow(k, 1.25) * HIGH, Math.sin(a) * r), TURN, SIZE.setScalar(size)));
    }
    this.chips.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      (o.geometry as THREE.BufferGeometry).dispose();
      (o.material as THREE.Material).dispose();
    });
    this.chips.dispose();
  }
}
const M = new THREE.Matrix4();
const AT = new THREE.Vector3();
const SIZE = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const TILT = new THREE.Euler();
