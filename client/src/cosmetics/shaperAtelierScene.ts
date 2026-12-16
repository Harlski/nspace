/**
 * Furniture for The Shaper's Atelier (see server `shaperAtelier.ts`). Pure Three.js meshes and
 * canvas sprites built from the welcome wire; Game owns Hexley (an avatar) and the mannequins.
 */
import * as THREE from "three";
import type { AtelierWire, AtelierStationWire } from "./galleryTypes.js";
import { glyphTexture, makePointsWorldSized } from "./procGlyphs.js";

export type AtelierScene = {
  root: THREE.Group;
  /** Returns true while something animated (keeps render-on-demand awake). */
  tick: (nowMs: number) => boolean;
  dispose: () => void;
};

const GOLD = 0xf6ae2d;
const WOOD = 0x4a2f5e;
const WOOD_DARK = 0x2c1d3c;

function stdMat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...opts });
}

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}

/** Rounded pill sign texture (title text on the station's accent colour). */
export function atelierSignSprite(text: string, color: number, worldH = 0.42): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "800 30px 'Muli', 'Mulish', sans-serif";
  ctx.font = font;
  const padX = 22;
  const w = Math.ceil(ctx.measureText(text).width + padX * 2);
  const h = 48;
  canvas.width = w;
  canvas.height = h;
  const hex = `#${color.toString(16).padStart(6, "0")}`;
  ctx.fillStyle = "rgba(18, 21, 46, 0.92)";
  ctx.beginPath();
  ctx.roundRect(2, 2, w - 4, h - 4, 20);
  ctx.fill();
  ctx.strokeStyle = hex;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = hex;
  ctx.fillText(text, w / 2, h / 2 + 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(worldH * (w / h), worldH, 1);
  s.renderOrder = 997;
  return s;
}

function ringMesh(r0: number, r1: number, color: number, opacity = 0.85): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(r0, r1, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

function stationPost(st: AtelierStationWire): THREE.Group {
  const g = new THREE.Group();
  // Sign on a slim post at the station's back edge.
  const px = st.x;
  const pz = st.z - st.hz + 0.2;
  const post = box(0.08, 2.2, 0.08, stdMat(WOOD_DARK), px, 0, pz);
  g.add(post);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 8),
    stdMat(st.color, { emissive: st.color, emissiveIntensity: 0.8 })
  );
  cap.position.set(px, 2.25, pz);
  g.add(cap);
  const sign = atelierSignSprite(st.title, st.color, 0.75);
  sign.position.set(px, 2.75, pz);
  g.add(sign);
  return g;
}

function sparkles(
  count: number,
  cx: number,
  cz: number,
  spread: number,
  color: number,
  y0: number,
  y1: number
): THREE.Points {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = cx + (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = y0 + Math.random() * (y1 - y0);
    pos[i * 3 + 2] = cz + (Math.random() - 0.5) * spread;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: glyphTexture("sparkle"),
    color,
    size: 0.22,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  makePointsWorldSized(pts, 0.22);
  pts.userData.base = pos.slice();
  return pts;
}

export function buildAtelierScene(wire: AtelierWire): AtelierScene {
  const root = new THREE.Group();
  root.name = "shaperAtelier";
  const animated: Array<(t: number) => void> = [];

  // --- Hexley's counter + back shelf -------------------------------------------------------
  const c = wire.counter;
  const cw = c.x1 - c.x0 + 1;
  const cx = (c.x0 + c.x1) / 2;
  root.add(box(cw, 0.6, 0.8, stdMat(WOOD), cx, 0, c.z));
  root.add(box(cw + 0.1, 0.08, 0.95, stdMat(GOLD, { metalness: 0.6, roughness: 0.3 }), cx, 0.6, c.z));
  // Front inlay strip.
  root.add(
    box(cw - 0.4, 0.12, 0.02, stdMat(0xf9a8d4, { emissive: 0xf9a8d4, emissiveIntensity: 0.9 }), cx, 0.3, c.z + 0.41)
  );
  // Back shelf wall with glowing cubbies.
  const shelfZ = c.z - 2.2;
  root.add(box(cw + 1, 2.4, 0.35, stdMat(WOOD_DARK), cx, 0, shelfZ));
  const cubbyColors = [0xa78bfa, 0x38bdf8, 0xfbbf24, 0xf472b6, 0x34d399];
  for (let i = 0; i < 5; i++) {
    for (let row = 0; row < 2; row++) {
      const col = cubbyColors[(i + row * 2) % cubbyColors.length]!;
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13),
        stdMat(col, { emissive: col, emissiveIntensity: 1.1 })
      );
      gem.position.set(c.x0 - 0.1 + i * ((cw + 0.2) / 4.5), 1.05 + row * 0.7, shelfZ + 0.3);
      root.add(gem);
      const phase = i * 0.7 + row;
      animated.push((t) => {
        gem.rotation.y = t * 0.0012 + phase;
        gem.position.y = 1.05 + row * 0.7 + Math.sin(t * 0.002 + phase) * 0.04;
      });
    }
  }
  const shop = atelierSignSprite("✦ THE SHAPER ✦", GOLD, 0.8);
  shop.position.set(cx, 2.85, shelfZ);
  root.add(shop);

  // --- Trophy case (earned Looks) --------------------------------------------------------
  const tr = wire.trophy;
  const tw = tr.x1 - tr.x0 + 1;
  const tx = (tr.x0 + tr.x1) / 2;
  root.add(box(tw, 0.5, 0.8, stdMat(WOOD), tx, 0, tr.z));
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(tw - 0.1, 1.1, 0.7),
    new THREE.MeshStandardMaterial({
      color: 0xbfe3ff,
      transparent: true,
      opacity: 0.22,
      roughness: 0.05,
      metalness: 0.2,
      depthWrite: false,
    })
  );
  glass.position.set(tx, 0.5 + 0.55, tr.z);
  root.add(glass);
  for (let i = 0; i < 3; i++) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.05, 0.22, 12),
      stdMat(GOLD, { metalness: 0.8, roughness: 0.25, emissive: 0x5a3a00 })
    );
    cup.position.set(tr.x0 - 0.2 + i * ((tw + 0.4) / 3) + 0.2, 0.65, tr.z);
    root.add(cup);
  }
  const trophySign = atelierSignSprite("Trophy Case", GOLD, 0.55);
  trophySign.position.set(tx, 1.95, tr.z);
  root.add(trophySign);

  // --- Fitting Mirror pad ----------------------------------------------------------------
  const mi = wire.mirror;
  const mirrorDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.62, 40),
    new THREE.MeshStandardMaterial({
      color: 0xdbe8ff,
      metalness: 0.9,
      roughness: 0.12,
      emissive: 0x334466,
    })
  );
  mirrorDisc.rotation.x = -Math.PI / 2;
  mirrorDisc.position.set(mi.x, 0.03, mi.z);
  root.add(mirrorDisc);
  const mirrorRing = ringMesh(0.62, 0.74, GOLD, 0.9);
  mirrorRing.position.set(mi.x, 0.04, mi.z);
  root.add(mirrorRing);
  const mirrorPulse = ringMesh(0.74, 0.82, 0xffffff, 0.4);
  mirrorPulse.position.set(mi.x, 0.045, mi.z);
  root.add(mirrorPulse);
  animated.push((t) => {
    const k = (t * 0.0006) % 1;
    mirrorPulse.scale.setScalar(1 + k * 0.5);
    (mirrorPulse.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k);
  });
  const mirrorSign = atelierSignSprite("Fitting Mirror", 0xdbe8ff, 0.45);
  mirrorSign.position.set(mi.x, 0.35, mi.z + 0.9);
  root.add(mirrorSign);
  const mirrorSparkles = sparkles(24, mi.x, mi.z, 1.1, 0xffffff, 0.1, 1.6);
  root.add(mirrorSparkles);
  animated.push((t) => {
    const arr = (mirrorSparkles.geometry.getAttribute("position") as THREE.BufferAttribute)
      .array as Float32Array;
    const base = mirrorSparkles.userData.base as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] = 0.1 + ((base[i + 1]! + t * 0.0004) % 1.5);
    }
    mirrorSparkles.geometry.getAttribute("position").needsUpdate = true;
  });

  // --- Featured pedestal -----------------------------------------------------------------
  const pe = wire.pedestal;
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.18, 32), stdMat(WOOD_DARK));
  tier1.position.set(pe.x, 0.09, pe.z);
  root.add(tier1);
  const tier2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 0.66, 0.12, 32),
    stdMat(GOLD, { metalness: 0.7, roughness: 0.3 })
  );
  tier2.position.set(pe.x, 0.24, pe.z);
  root.add(tier2);
  const spot = ringMesh(0.85, 1.25, 0xf9a8d4, 0.35);
  spot.position.set(pe.x, 0.02, pe.z);
  root.add(spot);
  animated.push((t) => {
    (spot.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.sin(t * 0.003) * 0.12;
  });

  // --- Station pads + signs --------------------------------------------------------------
  for (const st of wire.stations) {
    if (st.kind === "featured") {
      const s = atelierSignSprite("Today's Featured", st.color, 0.5);
      s.position.set(pe.x, 0.3, pe.z + 1.55);
      root.add(s);
      continue;
    }
    root.add(stationPost(st));
    if (st.kind === "aura") {
      const r = ringMesh(st.hx - 0.4, st.hx - 0.28, st.color, 0.55);
      r.position.set(st.x, 0.03, st.z);
      root.add(r);
      animated.push((t) => {
        r.rotation.z = t * 0.0002;
      });
    }
    if (st.kind === "deployable") {
      const pad = ringMesh(0.2, 0.32, st.color, 0.7);
      pad.position.set(st.x, 0.03, st.z);
      root.add(pad);
    }
  }

  // --- Entry arch ------------------------------------------------------------------------
  const archZ = 7.6;
  const pillarMat = stdMat(WOOD_DARK);
  root.add(box(0.3, 2.6, 0.3, pillarMat, -1.9, 0, archZ));
  root.add(box(0.3, 2.6, 0.3, pillarMat, 1.9, 0, archZ));
  root.add(box(4.1, 0.25, 0.35, stdMat(GOLD, { metalness: 0.6, roughness: 0.3 }), 0, 2.6, archZ));
  const archSign = atelierSignSprite("Welcome to the Atelier", 0xf9a8d4, 0.6);
  archSign.position.set(0, 3.15, archZ);
  root.add(archSign);

  return {
    root,
    tick: (now) => {
      for (const fn of animated) fn(now);
      return animated.length > 0;
    },
    dispose: () => {
      root.traverse((o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const m of mats) {
          const map = (m as THREE.SpriteMaterial).map;
          // Glyph textures are shared/cached; only dispose our own canvas sign textures.
          if (map && (map as THREE.CanvasTexture).isCanvasTexture && o instanceof THREE.Sprite) {
            map.dispose();
          }
          m.dispose();
        }
      });
      root.removeFromParent();
    },
  };
}
