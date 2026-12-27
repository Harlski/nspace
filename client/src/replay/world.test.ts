import { describe, expect, it } from "vitest";
import type { RoomLayout, Trace, Track } from "./api.js";
import { Person } from "./people.js";
import { TraceView } from "./pointerTrail.js";
import { rebuiltWorld, WorldPlayer, type World, type WorldTarget } from "./world.js";

type Block = { x: number; z: number; y?: number; active?: boolean };

/** Keeps the room the way the game would, from the calls the game gets. */
function fakeGame() {
  const blocks = new Map<string, Block>();
  const calls: string[] = [];
  const key = (b: Block): string => `${b.x},${b.z},${b.y ?? 0}`;
  const game = {
    applyRoomLayoutSnapshot(l: RoomLayout) {
      calls.push("build");
      blocks.clear();
      for (const b of (l.obstacles ?? []) as unknown as Block[]) blocks.set(key(b), b);
    },
    applyObstaclesDelta(add: Block[], remove: string[]) {
      calls.push(`delta +${add.length} -${remove.length}`);
      for (const k of remove) blocks.delete(k);
      for (const b of add) blocks.set(key(b), b);
    },
    setSignboards: () => calls.push("signs"),
  } as unknown as WorldTarget;
  const looks = (): string => [...blocks].map(([k, b]) => `${k}${b.active === false ? " spent" : ""}`).sort().join("; ");
  return { game, calls, looks };
}

const layout = (obstacles: Block[]): RoomLayout => ({ roomId: "hub", roomBounds: { minX: 0, maxX: 9, minZ: 0, maxZ: 9 }, obstacles: obstacles as never });

describe("a room that changes", () => {
  const world: World = {
    roomId: "hub",
    layout: layout([{ x: 1, z: 1, y: 0 }]),
    changes: [
      [100, { type: "obstaclesDelta", add: [{ x: 2, z: 2, y: 0 }], remove: [] }],
      [200, { type: "obstaclesDelta", add: [], remove: ["1,1,0"] }],
      [300, { type: "signboards", signboards: [{ id: "a" }] }],
      [400, { type: "obstaclesDelta", add: [{ x: 2, z: 2, y: 0, active: false }], remove: [] }],
    ],
  };

  it("is the same at a moment, whichever way it was reached", () => {
    const { game, calls, looks } = fakeGame();
    const player = new WorldPlayer(game);
    const at = (t: number): string => (player.show(world, t), looks());
    expect(at(0)).toBe("1,1,0");
    expect(at(250)).toBe("2,2,0");
    expect(at(500)).toBe("2,2,0 spent");
    expect(at(150)).toBe("1,1,0; 2,2,0");
    expect(at(0)).toBe("1,1,0");
    expect(at(500)).toBe("2,2,0 spent");
    // Built once; the rest only touches what differs.
    expect(calls.filter((c) => c === "build")).toHaveLength(1);
    expect(calls).toContain("signs");
    const before = calls.length;
    player.show(world, 510);
    expect(calls).toHaveLength(before);
  });

  it("goes over into the next recorded stretch without building the room again", () => {
    const { game, calls, looks } = fakeGame();
    const player = new WorldPlayer(game);
    player.show(world, 500);
    player.show({ roomId: "hub", layout: layout([{ x: 2, z: 2, y: 0, active: false }, { x: 5, z: 5, y: 0 }]), changes: [] }, 600);
    expect(looks()).toBe("2,2,0 spent; 5,5,0");
    expect(calls.filter((c) => c === "build")).toHaveLength(1);
    expect(calls.at(-2)).toBe("delta +1 -0");
    player.show({ roomId: "other", layout: layout([]), changes: [] }, 600);
    expect(calls.at(-1)).toBe("build");
  });
});

describe("a room without a recording", () => {
  it("has its gold blocks Spent and back, and stand-ins for those that are gone", () => {
    const now = layout([{ x: 1, z: 1, y: 0, claimable: true, active: false } as Block, { x: 3, z: 3, y: 0 }]);
    const world = rebuiltWorld("hub", now, [
      { x: 1, z: 1, y: 0, spent: [1000, 61_000, 70_000, 130_000] },
      { x: 8, z: 8, y: 1, spent: [2000, 62_000] },
    ]);
    expect(world.standIns).toBe(1);
    const { game, looks } = fakeGame();
    const player = new WorldPlayer(game);
    const at = (t: number): string => (player.show(world, t), looks());
    // Spent now, but not then.
    expect(at(0)).toBe("1,1,0; 3,3,0; 8,8,1");
    expect(at(3000)).toBe("1,1,0 spent; 3,3,0; 8,8,1 spent");
    expect(at(65_000)).toBe("1,1,0; 3,3,0; 8,8,1");
    expect(at(80_000)).toBe("1,1,0 spent; 3,3,0; 8,8,1");
  });
});

describe("another player", () => {
  const track: Track = {
    parts: [{ roomId: "hub", t0: 1000, t1: 5000, x: 1, z: 1 }, { roomId: "hub", t0: 9000, t1: 9500 }],
    walks: [{ t0: 2000, t1: 3000, roomId: "hub", source: "route", pts: [1, 1, 0, 5, 1, 0] }],
    marks: [{ t: 2500, k: "chat", roomId: "hub", text: "hi" }],
    poses: [4000, 7, 0.5, 7, 4200, 8, 0.5, 7],
  };
  const p = new Person("NQ1", { displayName: "Ann", username: null, profilePath: null }, track);
  const spot = (t: number) => p.poseAt(t, "hub");

  it("is only there while they were in the room", () => {
    expect(spot(500)).toBeNull();
    expect(spot(6000)).toBeNull();
    expect(p.poseAt(1500, "elsewhere")).toBeNull();
    // Back in the room, but nothing says where.
    expect(spot(9100)).toBeNull();
    expect(p.partAt(9100)).not.toBeNull();
  });
  it("stands, walks and is put somewhere", () => {
    expect([spot(1500)!.x, spot(2500)!.x, spot(3500)!.x]).toEqual([1, 3, 5]);
    expect([spot(4100)!.x, spot(4100)!.y, spot(4900)!.x]).toEqual([7.5, 0.5, 8]);
  });
  it("says things for a while", () => {
    expect(p.saidAt(2600, 1000)?.text).toBe("hi");
    expect(p.saidAt(4000, 1000)).toBeNull();
  });
});

describe("the mouse", () => {
  const trace: Trace = {
    start: 1000,
    pointer: [0, 0, 0, 100, 10, 0, 5000, 20, 0],
    view: [0, 1, 2, 12, 20, 90],
    away: [],
    windows: [],
    quality: [60_000, 48, 40, 90],
  };
  const v = new TraceView(trace);
  it("moves between places close in time and stands still otherwise", () => {
    expect(v.pointerAt(900)).toBeNull();
    expect(v.pointerAt(1050)).toEqual({ x: 5, z: 0 });
    expect(v.pointerAt(4000)).toEqual({ x: 10, z: 0 });
    expect(v.pointerAt(200_000)).toBeNull();
  });
  it("knows the view and how well the game ran", () => {
    expect(v.screenAt(2000)).toEqual({ x: 1, z: 2, high: 12, wide: 20, yaw: Math.PI / 2 });
    expect(v.qualityAt(62_000)).toBe("48 fps, 90 ms to the server");
    expect(v.qualityAt(2000)).toBe("");
  });
});
