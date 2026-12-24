import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { PORTAL_FX_IN_MS, PORTAL_FX_OUT_MS, PortalFx, portalFxPose } from "./portalFx.js";

/** The camera looks along -x, -z. */
const VIEW = { x: -1, z: -1 };

describe("portal effect", () => {
  it("fades in, holds for as long as it takes, then fades out", () => {
    expect(portalFxPose(0, 0, null).alpha).toBe(0);
    expect(portalFxPose(60_000, 0, null)).toMatchObject({ alpha: 1, scale: 1, done: false });
    expect(portalFxPose(PORTAL_FX_IN_MS + PORTAL_FX_OUT_MS, 0, PORTAL_FX_IN_MS)).toMatchObject({
      alpha: 0,
      done: true,
    });
  });

  it("follows the player and leaves the scene when done", () => {
    const scene = new THREE.Scene();
    const fx = new PortalFx(scene);
    expect(fx.update(0, { x: 0, y: 0, z: 0 }, false, VIEW)).toBe(false);
    fx.start(0);
    fx.update(500, { x: 4, y: 1, z: -2 }, false, VIEW);
    expect(fx.root.position.toArray()).toEqual([4, 1, -2]);
    expect(scene.children).toContain(fx.root);
    fx.end(500);
    fx.update(500 + PORTAL_FX_OUT_MS, { x: 4, y: 1, z: -2 }, false, VIEW);
    expect(fx.isActive()).toBe(false);
    expect(scene.children).toHaveLength(0);
  });

  it("puts the half nearest the camera in front of the player, the rest behind", () => {
    const fx = new PortalFx(new THREE.Scene());
    fx.start(0);
    fx.update(700, { x: 4, y: 1, z: -2 }, false, VIEW);
    const playerOrder = 2;
    const halves = { near: 0, far: 0 };
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    fx.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const near = o.renderOrder > playerOrder;
      if (o instanceof THREE.InstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          p.setFromMatrixPosition(m);
          expect(p.x + p.z > 0).toBe(near);
          halves[near ? "near" : "far"]++;
        }
        return;
      }
      const plane = (o.material as THREE.Material).clippingPlanes![0]!;
      // Kept: a point one tile towards the camera only on the near half.
      expect(plane.distanceToPoint(new THREE.Vector3(5, 1, -1)) > 0).toBe(near);
    });
    expect(halves.near).toBeGreaterThan(0);
    expect(halves.far).toBeGreaterThan(0);
    expect(halves.near + halves.far).toBe(10);
  });
});
