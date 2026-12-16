/**
 * "Stand here" markers for The Shaper: a flat hexagon tile at every try-on spot plus Hexley and
 * the Fitting Mirror. The tile you stand on lifts, glows and shows a chevron.
 */
import * as THREE from "three";

export type AtelierMarkerSpot = { id: string; x: number; z: number; color: number };

export type AtelierMarkers = {
  root: THREE.Group;
  /** `activeId` = the spot the player is standing on (or null). Returns true while animating. */
  update: (nowMs: number, activeId: string | null) => boolean;
  dispose: () => void;
};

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

type Part = {
  spot: AtelierMarkerSpot;
  group: THREE.Group;
  tick: (t: number, active: boolean) => void;
};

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

export function buildAtelierMarkers(spots: AtelierMarkerSpot[]): AtelierMarkers {
  const root = new THREE.Group();
  root.name = "shaperStandMarkers";
  const parts = spots.map((spot) => {
    const p = hexPart(spot);
    p.group.position.set(spot.x, 0, spot.z);
    root.add(p.group);
    return p;
  });
  return {
    root,
    update: (now, activeId) => {
      for (const p of parts) p.tick(now, p.spot.id === activeId);
      return true;
    },
    dispose: () => {
      root.traverse((o: THREE.Object3D) => {
        const mesh = o as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const m of mats) m.dispose();
      });
      root.removeFromParent();
    },
  };
}
