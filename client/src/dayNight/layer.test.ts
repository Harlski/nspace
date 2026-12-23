import * as THREE from "three";
import { expect, it } from "vitest";
import { SkyLayer } from "./layer.js";
import { skyAt } from "./sky.js";

function frame(viewH: number, x: number, z: number, yaw = 0) {
  const w = (viewH * 16) / 9;
  const camera = new THREE.OrthographicCamera(-w / 2, w / 2, viewH / 2, -viewH / 2);
  camera.position.set(Math.sin(yaw), 0.8, Math.cos(yaw)).multiplyScalar(50);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return {
    dtSec: 0,
    camera,
    center: { x, z },
    bufferHeight: 900,
    look: skyAt(0.3),
    background: new THREE.Color(0),
    reducedMotion: true,
  };
}

function clouds(layer: SkyLayer) {
  const u = ((layer.group.children[1] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
  const zoom = u.uZoom!.value as number;
  const scroll = u.uScroll!.value as THREE.Vector2;
  const stars = u.uShift!.value as THREE.Vector2;
  return { zoom, x: scroll.x, y: scroll.y, starsX: stars.x, starsY: stars.y };
}

it("zooming far from the middle of the room leaves the clouds where they are on screen", () => {
  const layer = new SkyLayer();
  layer.update(frame(18.9, 0, 0));
  layer.update(frame(18.9, 230, -140));
  const before = clouds(layer);
  for (const viewH of [22, 30, 38, 45.8]) {
    layer.update(frame(viewH, 230, -140));
    const now = clouds(layer);
    expect(now.x).toBe(before.x);
    expect(now.y).toBe(before.y);
    expect(now.zoom / viewH).toBeCloseTo(before.zoom / 18.9, 9); // same size on screen
  }
  layer.dispose();
});

it("turning the camera leaves clouds and stars where they are in the world", () => {
  const layer = new SkyLayer();
  layer.update(frame(18.9, 0, 0));
  layer.update(frame(18.9, 230, -140));
  const before = clouds(layer);
  for (const yaw of [0.4, 1.2, Math.PI / 2, Math.PI, 5]) {
    layer.update(frame(18.9, 230, -140, yaw));
    expect(clouds(layer)).toEqual(before);
  }
  layer.dispose();
});

it("walking moves the clouds less than the ground, zoomed in or out", () => {
  for (const viewH of [18.9, 45.8]) {
    const layer = new SkyLayer();
    layer.update(frame(viewH, 0, 0));
    layer.update(frame(viewH, 10, 0));
    const { x, zoom } = clouds(layer);
    expect(x * 88 * zoom).toBeCloseTo(-6.5, 9);
    layer.dispose();
  }
});
