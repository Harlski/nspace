/** A present on two balloons, for a world that gives some away. About one tile wide. */
import * as THREE from "three";

export function present(): THREE.Group {
  const all = new THREE.Group();
  const part = (geometry: THREE.BufferGeometry, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): void => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.22 }));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    all.add(mesh);
  };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.SphereGeometry(0.5, 18, 14);
  part(box, 0xff4f86, 0, 0, 0, 0.72, 0.5, 0.72);
  part(box, 0xff7fa6, 0, 0.3, 0, 0.84, 0.18, 0.84);
  for (const [sx, sz] of [[0.2, 0.86], [0.86, 0.2]] as const) part(box, 0xffdc55, 0, 0.06, 0, sx, 0.68, sz);
  for (const s of [-1, 1]) {
    part(ball, 0xffdc55, s * 0.17, 0.5, 0, 0.34, 0.2, 0.2);
    part(box, 0xffffff, s * 0.18, 0.85, 0, 0.025, 0.8, 0.025);
    part(ball, s < 0 ? 0x38b6ff : 0x4fd58a, s * 0.3, 1.42 + s * 0.06, 0, 0.56, 0.68, 0.56);
  }
  return all;
}
export function dropPresent(one: THREE.Group): void {
  one.removeFromParent();
  one.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  });
}
