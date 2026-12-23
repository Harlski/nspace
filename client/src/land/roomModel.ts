/** A room to carry around the map: thousands of blocks as one mesh, so moving it is one matrix. */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const FLOOR_Y = 0.07;

function paint(g: THREE.BufferGeometry, color: THREE.Color): void {
  const n = g.getAttribute("position").count;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) color.toArray(out, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(out, 3));
}

/** One mesh of its own colour: position, normal, colour and index only, so that all shapes can be merged. */
function bake(mesh: THREE.Mesh): THREE.BufferGeometry {
  const from = mesh.geometry as THREE.BufferGeometry;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", from.getAttribute("position").clone());
  const n = g.getAttribute("position").count;
  g.setIndex(from.index ? from.index.clone() : Array.from({ length: n }, (_, i) => i));
  if (from.hasAttribute("normal")) g.setAttribute("normal", from.getAttribute("normal").clone());
  else g.computeVertexNormals();
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as { color?: THREE.Color };
  paint(g, material.color ?? new THREE.Color(0xffffff));
  return g.applyMatrix4(mesh.matrixWorld);
}

export function bakeRoomModel(
  blocks: readonly THREE.Group[],
  floor: readonly (readonly [x: number, z: number, rgb: number])[]
): THREE.Group {
  const model = new THREE.Group();
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material): void => {
    if (parts.length === 0) return;
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    for (const p of parts) p.dispose();
    model.add(mesh);
  };
  add(
    floor.map(([x, z, rgb]) => {
      const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(x, FLOOR_Y, z);
      paint(g, new THREE.Color(rgb));
      return g;
    }),
    new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.95, roughness: 0.9 })
  );
  const parts: THREE.BufferGeometry[] = [];
  for (const g of blocks) {
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) parts.push(bake(o));
    });
  }
  add(parts, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.85, roughness: 0.9 }));
  return model;
}
