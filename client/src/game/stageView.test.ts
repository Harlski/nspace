import { expect, it } from "vitest";
import * as THREE from "three";
import { stageCamera, type Insets } from "./stageView.js";

const area = { minX: -4, maxX: 4, minZ: -4, maxZ: 4 };

/** Pixel of a spot in the room, with the camera of the game (`Game.applyCameraPose`). */
function pixel(at: THREE.Vector3, cam: { x: number; z: number; frustum: number }, view: { width: number; height: number; yaw: number }) {
  const half = cam.frustum / 2;
  const wide = half * (view.width / view.height);
  const camera = new THREE.OrthographicCamera(-wide, wide, half, -half, -1000, 1000);
  camera.position.set(18, 18, 18).applyAxisAngle(new THREE.Vector3(0, 1, 0), view.yaw).add(new THREE.Vector3(cam.x, 0, cam.z));
  camera.lookAt(cam.x, 0, cam.z);
  camera.updateMatrixWorld();
  const p = at.clone().project(camera);
  return { x: ((p.x + 1) / 2) * view.width, y: ((1 - p.y) / 2) * view.height };
}

it("shows the whole field clear of what covers the edges, on every screen and from every side", () => {
  const screens: Array<{ width: number; height: number; insets: Insets }> = [
    { width: 390, height: 760, insets: { top: 150, right: 0, bottom: 120, left: 0 } },
    { width: 360, height: 600, insets: { top: 150, right: 0, bottom: 120, left: 0 } },
    { width: 785, height: 362, insets: { top: 50, right: 60, bottom: 52, left: 240 } },
    { width: 1280, height: 720, insets: { top: 140, right: 0, bottom: 90, left: 0 } },
  ];
  for (const { insets, ...size } of screens) {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.4]) {
      const view = { ...size, yaw };
      const cam = stageCamera({ area, insets }, view);
      for (const x of [-4.5, 4.5]) {
        for (const z of [-4.5, 4.5]) {
          for (const y of [0, 1.2]) {
            const p = pixel(new THREE.Vector3(x, y, z), cam, view);
            const where = `${size.width}x${size.height} yaw ${yaw} at ${x},${y},${z}: ${p.x.toFixed(0)},${p.y.toFixed(0)}`;
            expect(p.x, where).toBeGreaterThanOrEqual(insets.left);
            expect(p.x, where).toBeLessThanOrEqual(size.width - insets.right);
            expect(p.y, where).toBeGreaterThanOrEqual(insets.top);
            expect(p.y, where).toBeLessThanOrEqual(size.height - insets.bottom);
          }
        }
      }
    }
  }
});

it("does not come closer than is good for a small field", () => {
  const cam = stageCamera({ area: { minX: 0, maxX: 1, minZ: 0, maxZ: 1 }, insets: { top: 0, right: 0, bottom: 0, left: 0 } }, { width: 1280, height: 720, yaw: 0 });
  expect(cam.frustum).toBeCloseTo(11);
});
