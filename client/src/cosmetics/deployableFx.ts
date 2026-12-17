/**
 * Runtime for deployable (usable item) effects: confetti, fireworks, bubbles, rain cloud,
 * disco ball, hearts. Each effect is a small self-contained particle rig driven by
 * {@link tickDeployableEffects}, which Game calls once per frame; it returns true while any
 * effect is animating so render-on-demand keeps drawing.
 *
 * Effects are purely visual and client-local - the server only validates the deploy and
 * broadcasts `presetId`, tile and expiry (see `server/src/cosmeticDeploy.ts`).
 */
import * as THREE from "three";
import { deployableLookFor, type DeployableKind } from "./cosmeticLooks.js";
import { glyphTexture, makePointsWorldSized, type GlyphId } from "./procGlyphs.js";
import { AROUND_AVATAR_RENDER_ORDER } from "./avatarLayers.js";

const SKIP = "skipBlockPickAndBounds";
const TAU = Math.PI * 2;

export type DeployableEffectHandle = {
  root: THREE.Group;
  dispose: () => void;
};

type Rig = {
  root: THREE.Group;
  /** Seconds since start. Returns false when the cycle has finished. */
  update: (t: number) => boolean;
  disposables: Array<{ dispose: () => void }>;
};

type ActiveEffect = {
  rig: Rig;
  kind: DeployableKind | null;
  palette: number[];
  startedAt: number;
  /** Hard stop (ms, performance clock) - server-authoritative expiry for one-shots. */
  endAt: number | null;
  loop: boolean;
  scene: THREE.Scene;
  x: number;
  z: number;
  disposed: boolean;
};

const active = new Set<ActiveEffect>();

/** Usables draw around the player (see `avatarLayers.ts`). */
export const DEPLOYABLE_RENDER_ORDER = AROUND_AVATAR_RENDER_ORDER;

/** True while any usable effect is live (avatar occluders only write depth then). */
export function deployableEffectsActive(): boolean {
  return active.size > 0;
}

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function rgbaPoints(
  count: number,
  glyph: GlyphId,
  size: number,
  blending: THREE.Blending,
  disposables: Rig["disposables"]
): { points: THREE.Points; pos: THREE.BufferAttribute; col: THREE.BufferAttribute } {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(count * 4).fill(1), 4);
  geo.setAttribute("position", pos);
  geo.setAttribute("color", col);
  const mat = new THREE.PointsMaterial({
    map: glyphTexture(glyph),
    size,
    sizeAttenuation: true,
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    blending,
    alphaTest: 0.01,
    toneMapped: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.userData[SKIP] = true;
  points.raycast = () => {};
  makePointsWorldSized(points, size);
  disposables.push(geo, mat);
  return { points, pos, col };
}

function setRgb(col: THREE.BufferAttribute, i: number, hex: number, a: number): void {
  col.setXYZW(i, ((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255, a);
}

const pick = <T,>(arr: readonly T[], i: number): T => arr[i % arr.length]!;

const tmpColor = new THREE.Color();
/** Like `setRgb` but colour-managed (sRGB hex → linear), so saturated colours stay saturated. */
function setSrgb(col: THREE.BufferAttribute, i: number, hex: number, a: number): void {
  tmpColor.setHex(hex);
  col.setXYZW(i, tmpColor.r, tmpColor.g, tmpColor.b, a);
}

// ---------------------------------------------------------------- rigs

function confettiRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 70;
  const geo = new THREE.PlaneGeometry(0.09, 0.15);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, toneMapped: false });
  disposables.push(geo, mat);
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  mesh.userData[SKIP] = true;
  mesh.raycast = () => {};
  const color = new THREE.Color();
  const seeds = Array.from({ length: N }, (_, i) => {
    const a = Math.random() * TAU;
    const up = 4.2 + Math.random() * 2.2;
    const out = 0.6 + Math.random() * 1.4;
    mesh.setColorAt(i, color.setHex(pick(palette, i)));
    return {
      vx: Math.cos(a) * out,
      vz: Math.sin(a) * out,
      vy: up,
      spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).normalize(),
      spinRate: 6 + Math.random() * 8,
      flutter: Math.random() * TAU,
    };
  });
  root.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  const DUR = 4.2;
  return {
    root,
    disposables,
    update: (t) => {
      for (let i = 0; i < N; i++) {
        const sd = seeds[i]!;
        // Burst up, then drift down slowly (paper drag) with a sideways flutter.
        const tt = Math.min(t, DUR);
        const rise = sd.vy * (1 - Math.exp(-tt * 3)) / 3;
        const fall = Math.max(0, tt - 0.45) * 0.55;
        const y = Math.max(0.03, 0.2 + rise - fall);
        const drag = (1 - Math.exp(-tt * 2.2)) / 2.2;
        p.set(
          sd.vx * drag + Math.sin(t * 3 + sd.flutter) * 0.08,
          y,
          sd.vz * drag + Math.cos(t * 2.6 + sd.flutter) * 0.08
        );
        q.setFromAxisAngle(sd.spin, t * sd.spinRate);
        m.compose(p, q, s);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = t < 0.05;
      mat.opacity = t > DUR - 0.8 ? Math.max(0, (DUR - t) / 0.8) : 1;
      return t < DUR;
    },
  };
}

function fireworkRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const rocket = rgbaPoints(14, "ember", 0.28, THREE.AdditiveBlending, disposables);
  const N = 90;
  const burst = rgbaPoints(N, "sparkle", 0.3, THREE.AdditiveBlending, disposables);
  root.add(rocket.points, burst.points);
  const APEX = 3.1;
  const RISE = 0.75;
  const dirs = Array.from({ length: N }, () => {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * TAU;
    const r = Math.sqrt(1 - u * u);
    return new THREE.Vector3(r * Math.cos(a), u, r * Math.sin(a)).multiplyScalar(1.3 + Math.random() * 0.5);
  });
  const hue = palette;
  const DUR = 3.4;
  return {
    root,
    disposables,
    update: (t) => {
      // Rocket climbs with a fading tail.
      for (let i = 0; i < 14; i++) {
        const lag = i * 0.035;
        const tt = Math.max(0, Math.min(RISE, t - lag));
        const y = 0.2 + (APEX - 0.2) * (1 - Math.pow(1 - tt / RISE, 2));
        rocket.pos.setXYZ(i, Math.sin(tt * 18) * 0.02, y, 0);
        const alive = t < RISE + 0.05;
        rocket.col.setXYZW(i, 1, 0.8, 0.45, alive ? (1 - i / 14) : 0);
      }
      rocket.pos.needsUpdate = true;
      rocket.col.needsUpdate = true;
      // Burst: radial, gravity, twinkle out.
      const bt = t - RISE;
      for (let i = 0; i < N; i++) {
        const d = dirs[i]!;
        if (bt < 0) {
          burst.col.setW(i, 0);
          continue;
        }
        const k = (1 - Math.exp(-bt * 2.6)) / 2.6;
        burst.pos.setXYZ(i, d.x * k * 1.6, APEX + d.y * k * 1.6 - 0.45 * bt * bt, d.z * k * 1.6);
        const life = 1 - bt / (DUR - RISE);
        const twinkle = 0.7 + 0.3 * Math.sin(bt * 30 + i);
        setRgb(burst.col, i, pick(hue, Math.floor(i / 22)), Math.max(0, life) * twinkle);
      }
      burst.pos.needsUpdate = true;
      burst.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

function bubblesRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 36;
  const pts = rgbaPoints(N, "bubble", 0.34, THREE.NormalBlending, disposables);
  root.add(pts.points);
  // Little machine on the floor.
  const baseGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.2, 16);
  const baseMat = new THREE.MeshBasicMaterial({ color: 0x5ad1ff, transparent: true, toneMapped: false });
  disposables.push(baseGeo, baseMat);
  const base = new THREE.Mesh(baseGeo, baseMat);
  base.position.y = 0.1;
  base.userData[SKIP] = true;
  root.add(base);
  const seeds = Array.from({ length: N }, (_, i) => ({
    born: (i / N) * 6.5,
    a: Math.random() * TAU,
    out: 0.2 + Math.random() * 0.9,
    rise: 0.5 + Math.random() * 0.5,
    wob: Math.random() * TAU,
    life: 2.2 + Math.random() * 1.3,
  }));
  const DUR = 9;
  return {
    root,
    disposables,
    update: (t) => {
      for (let i = 0; i < N; i++) {
        const sd = seeds[i]!;
        const lt = t - sd.born;
        if (lt < 0 || lt > sd.life) {
          pts.col.setW(i, 0);
          continue;
        }
        const f = lt / sd.life;
        pts.pos.setXYZ(
          i,
          Math.cos(sd.a) * sd.out * f + Math.sin(lt * 3 + sd.wob) * 0.08,
          0.25 + lt * sd.rise,
          Math.sin(sd.a) * sd.out * f
        );
        // Pop: quick fade at the very end.
        const a = Math.min(1, lt / 0.2) * (f > 0.92 ? (1 - f) / 0.08 : 1);
        setRgb(pts.col, i, pick(palette, i), a * 0.95);
      }
      pts.pos.needsUpdate = true;
      pts.col.needsUpdate = true;
      baseMat.opacity = t > DUR - 0.6 ? Math.max(0, (DUR - t) / 0.6) : 1;
      return t < DUR;
    },
  };
}

function rainCloudRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const CLOUD_Y = 2.2;
  const puffs = rgbaPoints(14, "soft", 0.85, THREE.NormalBlending, disposables);
  const drops = rgbaPoints(40, "drop", 0.13, THREE.NormalBlending, disposables);
  const splash = rgbaPoints(40, "ring", 0.22, THREE.NormalBlending, disposables);
  root.add(puffs.points, drops.points, splash.points);
  const puffSeeds = Array.from({ length: 14 }, (_, i) => ({
    x: (Math.random() - 0.5) * 0.9,
    y: (Math.random() - 0.3) * 0.22,
    z: (Math.random() - 0.5) * 0.6,
    shade: i % 3 === 0 ? 0xdfe7ef : pick(palette, 0),
  }));
  const dropSeeds = Array.from({ length: 40 }, () => ({
    x: (Math.random() - 0.5) * 0.9,
    z: (Math.random() - 0.5) * 0.55,
    phase: Math.random(),
  }));
  const DUR = 8;
  const FALL = 0.55;
  return {
    root,
    disposables,
    update: (t) => {
      const fadeIn = Math.min(1, t / 0.6);
      const fadeOut = t > DUR - 0.8 ? Math.max(0, (DUR - t) / 0.8) : 1;
      const k = fadeIn * fadeOut;
      for (let i = 0; i < 14; i++) {
        const s = puffSeeds[i]!;
        puffs.pos.setXYZ(i, s.x + Math.sin(t * 0.8 + i) * 0.03, CLOUD_Y + s.y, s.z);
        setRgb(puffs.col, i, s.shade, 0.95 * k);
      }
      for (let i = 0; i < 40; i++) {
        const s = dropSeeds[i]!;
        const p = ((t / FALL + s.phase) % 1 + 1) % 1;
        const raining = t > 0.5 && t < DUR - 0.6;
        drops.pos.setXYZ(i, s.x, CLOUD_Y - 0.1 - p * (CLOUD_Y - 0.1), s.z);
        setRgb(drops.col, i, pick(palette, 1), raining ? 0.85 : 0);
        // Splash ring grows briefly where each drop lands.
        splash.pos.setXYZ(i, s.x, 0.04, s.z);
        setRgb(splash.col, i, 0xcfeaff, raining && p > 0.85 ? (1 - p) / 0.15 * 0.7 : 0);
      }
      puffs.pos.needsUpdate = true;
      puffs.col.needsUpdate = true;
      drops.pos.needsUpdate = true;
      drops.col.needsUpdate = true;
      splash.pos.needsUpdate = true;
      splash.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

function discoRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const BALL_Y = 2.4;
  // Faceted mirror ball: non-indexed icosphere with a random grey per face.
  const ballGeo = new THREE.IcosahedronGeometry(0.32, 1).toNonIndexed();
  const faces = ballGeo.getAttribute("position").count / 3;
  const colors = new Float32Array(faces * 9);
  for (let f = 0; f < faces; f++) {
    const g = 0.45 + Math.random() * 0.55;
    for (let v = 0; v < 3; v++) colors.set([g, g, g * 1.05], f * 9 + v * 3);
  }
  ballGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const ballMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false });
  disposables.push(ballGeo, ballMat);
  const ball = new THREE.Mesh(ballGeo, ballMat);
  ball.position.y = BALL_Y;
  ball.userData[SKIP] = true;
  root.add(ball);
  // String.
  const stringGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.6, 4);
  disposables.push(stringGeo);
  const string = new THREE.Mesh(stringGeo, ballMat);
  string.position.y = BALL_Y + 0.6;
  root.add(string);
  // Coloured floor spots + faint beams.
  const SPOTS = 6;
  const spotGeo = new THREE.CircleGeometry(0.28, 20);
  const spotTex = glyphTexture("soft");
  disposables.push(spotGeo);
  const spots: Array<{ mesh: THREE.Mesh; beam: THREE.Mesh; mat: THREE.MeshBasicMaterial; beamMat: THREE.MeshBasicMaterial }> = [];
  for (let i = 0; i < SPOTS; i++) {
    const mat = new THREE.MeshBasicMaterial({
      map: spotTex,
      color: pick(palette, i),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(spotGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.userData[SKIP] = true;
    const beamGeo = new THREE.CylinderGeometry(0.01, 0.12, 1, 8, 1, true);
    beamGeo.translate(0, -0.5, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: pick(palette, i),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.userData[SKIP] = true;
    disposables.push(mat, beamGeo, beamMat);
    root.add(mesh, beam);
    spots.push({ mesh, beam, mat, beamMat });
  }
  const glints = rgbaPoints(8, "sparkle", 0.22, THREE.AdditiveBlending, disposables);
  root.add(glints.points);
  const up = new THREE.Vector3(0, 1, 0);
  const tmp = new THREE.Vector3();
  const DUR = 10;
  return {
    root,
    disposables,
    update: (t) => {
      const k = Math.min(1, t / 0.5) * (t > DUR - 0.8 ? Math.max(0, (DUR - t) / 0.8) : 1);
      ball.rotation.y = t * 1.6;
      ballMat.opacity = k;
      for (let i = 0; i < SPOTS; i++) {
        const s = spots[i]!;
        const a = t * (i % 2 ? 0.9 : -0.7) + (i / SPOTS) * TAU;
        const r = 0.9 + 0.6 * Math.sin(t * 0.8 + i);
        const sx = Math.cos(a) * r;
        const sz = Math.sin(a) * r;
        s.mesh.position.set(sx, 0.05 + i * 0.002, sz);
        s.mat.opacity = 0.75 * k;
        // Beam from ball to spot.
        tmp.set(sx, 0.05 - BALL_Y, sz);
        const len = tmp.length();
        s.beam.position.set(0, BALL_Y, 0);
        s.beam.scale.set(1, len, 1);
        s.beam.quaternion.setFromUnitVectors(up, tmp.normalize().negate());
        s.beamMat.opacity = 0.13 * k;
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + t * 1.6;
        glints.pos.setXYZ(i, Math.cos(a) * 0.34, BALL_Y + Math.sin(i * 2.1) * 0.2, Math.sin(a) * 0.34);
        const tw = Math.max(0, Math.sin(t * 9 + i * 1.7));
        glints.col.setXYZW(i, 1, 1, 1, tw * tw * k);
      }
      glints.pos.needsUpdate = true;
      glints.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

function heartsRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 26;
  const pts = rgbaPoints(N, "heart", 0.3, THREE.NormalBlending, disposables);
  const glow = rgbaPoints(1, "soft", 1.6, THREE.AdditiveBlending, disposables);
  root.add(glow.points, pts.points);
  const seeds = Array.from({ length: N }, (_, i) => ({
    born: (i / N) * 2.2,
    a: Math.random() * TAU,
    out: 0.25 + Math.random() * 0.7,
    rise: 0.8 + Math.random() * 0.6,
    wob: Math.random() * TAU,
  }));
  const DUR = 5;
  return {
    root,
    disposables,
    update: (t) => {
      glow.pos.setXYZ(0, 0, 0.3, 0);
      setRgb(glow.col, 0, 0xff4d8d, Math.max(0, 0.6 * (1 - t / 1.2)));
      for (let i = 0; i < N; i++) {
        const sd = seeds[i]!;
        const lt = t - sd.born;
        const life = 2.6;
        if (lt < 0 || lt > life) {
          pts.col.setW(i, 0);
          continue;
        }
        const f = lt / life;
        pts.pos.setXYZ(
          i,
          Math.cos(sd.a) * sd.out * Math.sqrt(f) + Math.sin(lt * 3.2 + sd.wob) * 0.1,
          0.3 + lt * sd.rise,
          Math.sin(sd.a) * sd.out * Math.sqrt(f)
        );
        setRgb(pts.col, i, pick(palette, i), Math.min(1, lt / 0.15) * (1 - f));
      }
      glow.pos.needsUpdate = true;
      glow.col.needsUpdate = true;
      pts.pos.needsUpdate = true;
      pts.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

/** Fallback for unknown presets (older test fixtures): a fading ring. */
/** Snow Flurry - snowflakes swirl down in a column around the player and settle. */
function snowRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 60;
  const flakes = rgbaPoints(N, "snowflake", 0.2, THREE.NormalBlending, disposables);
  const glow = rgbaPoints(1, "soft", 1.6, THREE.AdditiveBlending, disposables);
  root.add(glow.points, flakes.points);
  const TOP = 2.6;
  const seeds = Array.from({ length: N }, () => ({
    a: Math.random() * TAU,
    r: 0.25 + Math.random() * 0.75,
    phase: Math.random(),
    fall: 1.6 + Math.random() * 1.2,
    spin: (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.8),
  }));
  const DUR = 6.5;
  return {
    root,
    disposables,
    update: (t) => {
      const k = Math.min(1, t / 0.5) * (t > DUR - 1 ? Math.max(0, DUR - t) : 1);
      glow.pos.setXYZ(0, 0, 0.05, 0);
      setRgb(glow.col, 0, pick(palette, 1), 0.25 * k);
      for (let i = 0; i < N; i++) {
        const sd = seeds[i]!;
        const p = ((t / sd.fall + sd.phase) % 1 + 1) % 1;
        const a = sd.a + t * sd.spin;
        flakes.pos.setXYZ(i, Math.cos(a) * sd.r, TOP * (1 - p) + 0.05, Math.sin(a) * sd.r);
        setRgb(flakes.col, i, pick(palette, i), k * (p > 0.9 ? (1 - p) / 0.1 : 1) * 0.95);
      }
      flakes.pos.needsUpdate = true;
      flakes.col.needsUpdate = true;
      glow.pos.needsUpdate = true;
      glow.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

/** Sky Lanterns - warm lanterns lift off around the player and drift up into the dark. */
function lanternsRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 7;
  const lanterns = rgbaPoints(N, "lantern", 0.42, THREE.NormalBlending, disposables);
  const halos = rgbaPoints(N, "soft", 0.9, THREE.AdditiveBlending, disposables);
  root.add(halos.points, lanterns.points);
  const seeds = Array.from({ length: N }, (_, i) => ({
    a: (i / N) * TAU + Math.random() * 0.5,
    r: 0.45 + Math.random() * 0.35,
    born: i * 0.45,
    rise: 0.45 + Math.random() * 0.2,
    drift: (Math.random() - 0.5) * 0.25,
    sway: Math.random() * TAU,
  }));
  const DUR = 7.5;
  return {
    root,
    disposables,
    update: (t) => {
      for (let i = 0; i < N; i++) {
        const sd = seeds[i]!;
        const lt = t - sd.born;
        if (lt < 0) {
          lanterns.col.setW(i, 0);
          halos.col.setW(i, 0);
          continue;
        }
        const y = 0.35 + lt * sd.rise;
        const r = sd.r + lt * 0.08;
        const x = Math.cos(sd.a) * r + Math.sin(lt * 1.3 + sd.sway) * 0.06 + sd.drift * lt;
        const z = Math.sin(sd.a) * r;
        const flicker = 0.85 + 0.15 * Math.sin(lt * 9 + i * 2);
        const a = Math.min(1, lt / 0.6) * (t > DUR - 1.2 ? Math.max(0, (DUR - t) / 1.2) : 1);
        lanterns.pos.setXYZ(i, x, y, z);
        halos.pos.setXYZ(i, x, y, z);
        setRgb(lanterns.col, i, pick(palette, i), a);
        setRgb(halos.col, i, pick(palette, i + 1), a * 0.45 * flicker);
      }
      lanterns.pos.needsUpdate = true;
      lanterns.col.needsUpdate = true;
      halos.pos.needsUpdate = true;
      halos.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

/** Sparkler Fountain - a ring of sparks sprays up around the player and arcs back down. */
function sparklerRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 120;
  const sparks = rgbaPoints(N, "ember", 0.16, THREE.AdditiveBlending, disposables);
  root.add(sparks.points);
  const G = 4.2;
  const seeds = Array.from({ length: N }, () => ({
    a: Math.random() * TAU,
    born: Math.random() * 0.9,
    out: 0.35 + Math.random() * 0.45,
    up: 3 + Math.random() * 1.4,
    life: 0.9 + Math.random() * 0.5,
  }));
  const DUR = 5;
  const EMIT = DUR - 1.2;
  return {
    root,
    disposables,
    update: (t) => {
      for (let i = 0; i < N; i++) {
        const sd = seeds[i]!;
        // Each spark relaunches every `life` seconds while the fountain is on.
        const since = t - sd.born;
        if (since < 0) {
          sparks.col.setW(i, 0);
          continue;
        }
        const cycle = Math.floor(since / sd.life);
        const lt = since - cycle * sd.life;
        const launchedAt = sd.born + cycle * sd.life;
        if (launchedAt > EMIT) {
          sparks.col.setW(i, 0);
          continue;
        }
        const a = sd.a + cycle * 2.4;
        const ring = 0.18;
        const x = Math.cos(a) * (ring + sd.out * lt);
        const z = Math.sin(a) * (ring + sd.out * lt);
        const y = Math.max(0.02, 0.1 + sd.up * lt - 0.5 * G * lt * lt);
        sparks.pos.setXYZ(i, x, y, z);
        const f = lt / sd.life;
        setRgb(sparks.col, i, pick(palette, i), (1 - f) * (0.7 + 0.3 * Math.sin(lt * 40 + i)));
      }
      sparks.pos.needsUpdate = true;
      sparks.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

/**
 * Christmas Lights - a string of bulbs spirals up around the player like a tree, lighting bottom
 * to top, twinkles in alternating colours, then a gold star pops on top.
 */
function xmasLightsRig(palette: number[]): Rig {
  const root = new THREE.Group();
  const disposables: Rig["disposables"] = [];
  const N = 40;
  const TURNS = 3.6;
  const H = 2.1;
  const R0 = 0.78;
  const bulbs = rgbaPoints(N, "bulb", 0.22, THREE.NormalBlending, disposables);
  const halos = rgbaPoints(N, "soft", 0.34, THREE.AdditiveBlending, disposables);
  const star = rgbaPoints(1, "star5", 0.42, THREE.AdditiveBlending, disposables);
  const starGlow = rgbaPoints(1, "soft", 1.1, THREE.AdditiveBlending, disposables);
  // The wire: a thin dark-green line through every bulb.
  const wirePos = new Float32Array(N * 3);
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute("position", new THREE.BufferAttribute(wirePos, 3));
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1d6b34, transparent: true, opacity: 0, depthWrite: false });
  const wire = new THREE.Line(wireGeo, wireMat);
  wire.frustumCulled = false;
  wire.userData[SKIP] = true;
  wire.raycast = () => {};
  disposables.push(wireGeo, wireMat);
  root.add(wire, halos.points, bulbs.points, starGlow.points, star.points);
  const at = (i: number): [number, number, number] => {
    const f = i / (N - 1);
    const a = f * TURNS * TAU;
    const r = R0 * (1 - f * 0.82);
    return [Math.cos(a) * r, 0.12 + f * H, Math.sin(a) * r];
  };
  for (let i = 0; i < N; i++) {
    const [x, y, z] = at(i);
    wirePos[i * 3] = x;
    wirePos[i * 3 + 1] = y;
    wirePos[i * 3 + 2] = z;
    bulbs.pos.setXYZ(i, x, y - 0.03, z);
    halos.pos.setXYZ(i, x, y, z);
  }
  star.pos.setXYZ(0, 0, 0.12 + H + 0.2, 0);
  starGlow.pos.setXYZ(0, 0, 0.12 + H + 0.2, 0);
  bulbs.pos.needsUpdate = true;
  halos.pos.needsUpdate = true;
  star.pos.needsUpdate = true;
  starGlow.pos.needsUpdate = true;
  const LIGHT_UP = 1.4;
  const DUR = 7;
  return {
    root,
    disposables,
    update: (t) => {
      const out = t > DUR - 1 ? Math.max(0, DUR - t) : 1;
      wireMat.opacity = 0.75 * Math.min(1, t / 0.3) * out;
      // Two alternating sets swap brightness, like a chasing light string.
      const chase = Math.floor(t * 2.2) % 2;
      for (let i = 0; i < N; i++) {
        const on = Math.min(1, Math.max(0, (t - (i / N) * LIGHT_UP) / 0.15));
        const lit = t > LIGHT_UP + 0.3 && i % 2 === chase ? 0.45 : 1;
        const c = pick(palette, i);
        setSrgb(bulbs.col, i, c, on * out * (0.6 + 0.4 * lit));
        setSrgb(halos.col, i, c, on * out * 0.3 * lit);
      }
      const s = Math.min(1, Math.max(0, (t - LIGHT_UP) / 0.25));
      const tw = 0.85 + 0.15 * Math.sin(t * 6);
      setSrgb(star.col, 0, 0xffe27a, s * out);
      setSrgb(starGlow.col, 0, 0xffd54a, s * out * 0.6 * tw);
      bulbs.col.needsUpdate = true;
      halos.col.needsUpdate = true;
      star.col.needsUpdate = true;
      starGlow.col.needsUpdate = true;
      return t < DUR;
    },
  };
}

function ringRig(): Rig {
  const root = new THREE.Group();
  const geo = new THREE.RingGeometry(0.2, 0.9, 24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.06;
  mesh.userData[SKIP] = true;
  root.add(mesh);
  return {
    root,
    disposables: [geo, mat],
    update: (t) => {
      mat.opacity = 0.7 * Math.max(0, 1 - t / 3);
      return t < 3;
    },
  };
}

function buildRig(kind: DeployableKind | null, palette: number[]): Rig {
  switch (kind) {
    case "confetti":
      return confettiRig(palette);
    case "firework":
      return fireworkRig(palette);
    case "bubbles":
      return bubblesRig(palette);
    case "raincloud":
      return rainCloudRig(palette);
    case "disco":
      return discoRig(palette);
    case "hearts":
      return heartsRig(palette);
    case "snow":
      return snowRig(palette);
    case "lanterns":
      return lanternsRig(palette);
    case "sparkler":
      return sparklerRig(palette);
    case "xmaslights":
      return xmasLightsRig(palette);
    default:
      return ringRig();
  }
}

function disposeRig(rig: Rig): void {
  rig.root.removeFromParent();
  for (const d of rig.disposables) d.dispose();
  rig.disposables.length = 0;
}

function mount(effect: ActiveEffect): void {
  effect.rig.root.position.set(effect.x, 0, effect.z);
  effect.rig.root.traverse((o: THREE.Object3D) => {
    o.renderOrder = DEPLOYABLE_RENDER_ORDER;
  });
  effect.rig.root.userData[SKIP] = true;
  effect.scene.add(effect.rig.root);
}

/**
 * Start an effect at tile (x, z). One-shots stop at their natural end or at `expiresAtMs`
 * (wall clock, server expiry) - whichever is first. `loop` effects (Shaper previews, sale
 * displays) restart until disposed.
 */
export function startDeployableEffect(
  scene: THREE.Scene,
  presetId: string,
  x: number,
  z: number,
  opts?: { loop?: boolean; expiresAtMs?: number }
): DeployableEffectHandle {
  const look = deployableLookFor(presetId);
  const palette = look?.palette ?? [0xffffff];
  const kind = look?.kind ?? null;
  const start = nowMs();
  const endAt =
    !opts?.loop && opts?.expiresAtMs
      ? start + Math.max(1500, opts.expiresAtMs - Date.now())
      : null;
  const effect: ActiveEffect = {
    rig: buildRig(kind, palette),
    kind,
    palette,
    startedAt: start,
    endAt,
    loop: opts?.loop === true,
    scene,
    x,
    z,
    disposed: false,
  };
  mount(effect);
  effect.rig.update(0);
  active.add(effect);
  const dispose = (): void => {
    if (effect.disposed) return;
    effect.disposed = true;
    active.delete(effect);
    disposeRig(effect.rig);
  };
  return {
    get root() {
      return effect.rig.root;
    },
    dispose,
  };
}

/** Advance every live effect. Returns true while anything is animating. */
export function tickDeployableEffects(): boolean {
  if (active.size === 0) return false;
  const now = nowMs();
  for (const effect of [...active]) {
    const t = (now - effect.startedAt) / 1000;
    if (t < 0) {
      effect.rig.root.visible = false;
      continue;
    }
    effect.rig.root.visible = true;
    const running = effect.rig.update(t);
    const expired = effect.endAt !== null && now >= effect.endAt;
    if (running && !expired) continue;
    if (effect.loop) {
      // Short breather between preview cycles, then rebuild (fresh random seeds).
      disposeRig(effect.rig);
      effect.rig = buildRig(effect.kind, effect.palette);
      effect.startedAt = now + 600;
      mount(effect);
      effect.rig.update(0);
      continue;
    }
    effect.disposed = true;
    active.delete(effect);
    disposeRig(effect.rig);
  }
  return true;
}

export function activeDeployableEffectCountForTests(): number {
  return active.size;
}

export function clearDeployableEffectsForTests(): void {
  for (const e of [...active]) {
    active.delete(e);
    disposeRig(e.rig);
  }
}
