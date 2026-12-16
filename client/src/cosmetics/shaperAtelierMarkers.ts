/**
 * "Stand here" markers for The Shaper's Atelier: one per try-on spot plus Hexley's counter and
 * the Fitting Mirror. Three looks to choose from (picked per session while we decide):
 *
 * - `ring`   soft coloured ring on the floor at every spot; the one you stand in fills and pulses.
 * - `hex`    flat hexagon tile at every spot; the one you stand in lifts, glows and shows a chevron.
 * - `beacon` nothing at rest; the nearest spot within reach shows a light column and a bobbing
 *            diamond, which turns solid once you are standing in it.
 */
import * as THREE from "three";

export type AtelierMarkerStyle = "ring" | "hex" | "beacon";
export const ATELIER_MARKER_STYLES: readonly AtelierMarkerStyle[] = ["ring", "hex", "beacon"];

export type AtelierMarkerSpot = { id: string; x: number; z: number; color: number };

export type AtelierMarkers = {
  root: THREE.Group;
  /** `activeId` = the spot the player is standing in (or null). Returns true while animating. */
  update: (nowMs: number, selfX: number, selfZ: number, activeId: string | null) => boolean;
  dispose: () => void;
};

/** How far away the `beacon` style starts showing the nearest spot. */
const BEACON_REACH = 3.2;

function basic(color: number, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

function flat(geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

/** Vertical gradient (bright at the floor, gone at the top) for the beacon column. */
let beamTexture: THREE.CanvasTexture | null = null;
function beamTex(): THREE.CanvasTexture {
  if (beamTexture) return beamTexture;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(1, "rgba(255,255,255,1)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 64);
  beamTexture = new THREE.CanvasTexture(c);
  return beamTexture;
}

type Part = {
  spot: AtelierMarkerSpot;
  group: THREE.Group;
  tick: (t: number, active: boolean, near: boolean) => void;
};

function ringPart(spot: AtelierMarkerSpot): Part {
  const group = new THREE.Group();
  const ringMat = basic(spot.color, 0.4);
  const ring = flat(new THREE.RingGeometry(0.42, 0.52, 40), ringMat, 0.025);
  const fillMat = basic(spot.color, 0);
  const fill = flat(new THREE.CircleGeometry(0.42, 40), fillMat, 0.02);
  const pulseMat = basic(spot.color, 0);
  const pulse = flat(new THREE.RingGeometry(0.52, 0.58, 40), pulseMat, 0.03);
  group.add(fill, ring, pulse);
  return {
    spot,
    group,
    tick: (t, active) => {
      ringMat.opacity = active ? 0.95 : 0.4;
      fillMat.opacity = active ? 0.28 : 0.06;
      if (active) {
        const k = (t * 0.0012) % 1;
        pulse.scale.setScalar(1 + k * 0.6);
        pulseMat.opacity = 0.7 * (1 - k);
      } else {
        pulseMat.opacity = 0;
      }
    },
  };
}

function hexPart(spot: AtelierMarkerSpot): Part {
  const group = new THREE.Group();
  const tileMat = new THREE.MeshStandardMaterial({
    color: spot.color,
    emissive: spot.color,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.55,
    roughness: 0.5,
  });
  const tile = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 6), tileMat);
  tile.rotation.y = Math.PI / 6;
  tile.position.y = 0.025;
  const edgeMat = basic(spot.color, 0.6);
  // Slightly larger, thinner hex under the tile reads as its glowing outline.
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.03, 6), edgeMat);
  edge.rotation.y = Math.PI / 6;
  edge.position.y = 0.015;
  const chevMat = new THREE.MeshBasicMaterial({ color: spot.color, transparent: true, opacity: 0 });
  const chevShape = new THREE.Shape();
  chevShape.moveTo(-0.16, 0.08);
  chevShape.lineTo(0, -0.08);
  chevShape.lineTo(0.16, 0.08);
  chevShape.lineTo(0.16, 0.16);
  chevShape.lineTo(0, 0);
  chevShape.lineTo(-0.16, 0.16);
  chevShape.closePath();
  const chev = new THREE.Mesh(new THREE.ShapeGeometry(chevShape), chevMat);
  chev.position.y = 0.6;
  group.add(tile, edge, chev);
  return {
    spot,
    group,
    tick: (t, active) => {
      const lift = active ? 0.06 : 0;
      tile.position.y = 0.025 + lift;
      edge.position.y = 0.015 + lift;
      tileMat.opacity = active ? 0.85 : 0.45;
      tileMat.emissiveIntensity = active ? 0.9 + Math.sin(t * 0.006) * 0.25 : 0.25;
      edgeMat.opacity = active ? 1 : 0.55;
      chevMat.opacity = active ? 0.95 : 0;
      chev.position.y = 0.55 + Math.sin(t * 0.005) * 0.06;
    },
  };
}

function beaconPart(spot: AtelierMarkerSpot): Part {
  const group = new THREE.Group();
  const dotMat = basic(spot.color, 0.35);
  const dot = flat(new THREE.CircleGeometry(0.08, 16), dotMat, 0.02);
  const beamMat = new THREE.MeshBasicMaterial({
    color: spot.color,
    map: beamTex(),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 2.4, 24, 1, true), beamMat);
  beam.position.y = 1.2;
  const baseMat = basic(spot.color, 0);
  const base = flat(new THREE.RingGeometry(0.4, 0.5, 40), baseMat, 0.025);
  const gemMat = new THREE.MeshStandardMaterial({
    color: spot.color,
    emissive: spot.color,
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0,
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), gemMat);
  gem.scale.y = 1.5;
  group.add(dot, base, beam, gem);
  return {
    spot,
    group,
    tick: (t, active, near) => {
      const on = active || near;
      beamMat.opacity = active ? 0.55 : near ? 0.28 : 0;
      baseMat.opacity = active ? 0.95 : near ? 0.5 : 0;
      gemMat.opacity = on ? 1 : 0;
      gem.visible = on;
      beam.visible = on;
      dotMat.opacity = on ? 0 : 0.3;
      gem.position.y = 2.15 + Math.sin(t * 0.004) * 0.1;
      gem.rotation.y = t * 0.002;
    },
  };
}

export function buildAtelierMarkers(
  spots: AtelierMarkerSpot[],
  style: AtelierMarkerStyle
): AtelierMarkers {
  const root = new THREE.Group();
  root.name = `atelierMarkers:${style}`;
  const make = style === "hex" ? hexPart : style === "beacon" ? beaconPart : ringPart;
  const parts = spots.map((spot) => {
    const p = make(spot);
    p.group.position.set(spot.x, 0, spot.z);
    root.add(p.group);
    return p;
  });
  return {
    root,
    update: (now, sx, sz, activeId) => {
      let nearestId: string | null = null;
      if (style === "beacon" && !activeId) {
        let best = BEACON_REACH;
        for (const p of parts) {
          const d = Math.hypot(sx - p.spot.x, sz - p.spot.z);
          if (d < best) {
            best = d;
            nearestId = p.spot.id;
          }
        }
      }
      for (const p of parts) p.tick(now, p.spot.id === activeId, p.spot.id === nearestId);
      return true;
    },
    dispose: () => {
      root.traverse((o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const m of mats) m.dispose(); // shared beam texture stays cached
      });
      root.removeFromParent();
    },
  };
}
