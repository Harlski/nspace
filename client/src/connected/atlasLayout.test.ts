import { describe, expect, it } from "vitest";
import { boxOf, CELL, fitCamera, neighbour, placeOf, routesOf, toMap, toScreen, zoomAt } from "./atlasLayout.js";

const CORE = ["chamber", "hub", "directory", "canvas", "pixel", "field", "land"];
const world = (n: number) => [
  ...CORE.map((id) => ({ id, slot: null, links: [] as string[] })),
  ...Array.from({ length: n }, (_, slot) => ({ id: `r${slot}`, slot, links: [] as string[] })),
];

describe("world map layout", () => {
  it("never puts two islands on top of each other, up to a full map", () => {
    const places = world(600).map(placeOf);
    let nearest = Infinity;
    for (let i = 0; i < places.length; i++) {
      for (let j = 0; j < i; j++) {
        nearest = Math.min(nearest, Math.hypot(places[i]!.x - places[j]!.x, (places[i]!.y - places[j]!.y) / 0.72));
      }
    }
    expect(nearest).toBeGreaterThan(CELL * 0.7);
  });

  it("lies around the core from the first rooms on", () => {
    const box = boxOf(world(6).map(placeOf));
    expect(box.minX).toBeLessThan(-CELL * 2);
    expect(box.maxX).toBeGreaterThan(CELL * 2);
    expect(new Set(world(6).map((r) => placeOf(r).region)).size).toBe(7);
  });

  it("ties every island to the rest, real ways first and without doubles", () => {
    const rooms = world(20);
    rooms[0]!.links = ["hub", "r3", "nowhere"];
    rooms[1]!.links = ["chamber"];
    const routes = routesOf(rooms, new Map(rooms.map((r) => [r.id, placeOf(r)])));
    expect(routes.filter((r) => r.kind === "way")).toEqual([
      { a: "chamber", b: "hub", kind: "way" },
      { a: "chamber", b: "r3", kind: "way" },
    ]);
    const reached = new Set(["chamber"]);
    for (let i = 0; i < rooms.length; i++) {
      for (const { a, b } of routes) if (reached.has(a) || reached.has(b)) reached.add(a).add(b);
    }
    expect(reached.size).toBe(rooms.length);
    expect(routes.length).toBe(rooms.length - 1);
  });

  it("keeps the point under the cursor while zooming, and stops at both ends", () => {
    const view = { width: 900, height: 600 };
    const box = boxOf(world(30).map(placeOf));
    const cam = { x: 10, y: 20, scale: 0.8 };
    const at = { x: 500, y: 260 };
    const after = zoomAt(cam, 1.4, at, box, view);
    const [p, q] = [toMap(at, cam, view), toMap(at, after, view)];
    expect(q.x).toBeCloseTo(p.x);
    expect(q.y).toBeCloseTo(p.y);
    expect(zoomAt(cam, 1000, at, box, view).scale).toBeLessThan(3);
    expect(zoomAt(cam, 0.0001, at, box, view).scale).toBeGreaterThan(0.05);
  });

  it("shows every island when it shows everything", () => {
    for (const view of [{ width: 1060, height: 760 }, { width: 390, height: 700 }]) {
      const places = world(28).map(placeOf);
      const cam = fitCamera(boxOf(places), view);
      for (const p of places.map((q) => toScreen(q, cam, view))) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(view.width);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(view.height);
      }
    }
  });

  it("arrow keys go to the island on that side", () => {
    const places = new Map(world(0).map((r) => [r.id, placeOf(r)]));
    const hub = places.get("chamber")!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const p = places.get(neighbour(hub, dx, dy, places)!)!;
      expect((p.x - hub.x) * dx + (p.y - hub.y) * dy).toBeGreaterThan(0);
    }
    expect(neighbour({ x: 1e6, y: 0 }, 1, 0, places)).toBeNull();
  });
});
