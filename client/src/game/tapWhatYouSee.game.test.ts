import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Group } from "three";
import { Game } from "./Game.js";
import { pathfindTerrain } from "./grid.js";

const ME = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const SIZE = { w: 390, h: 844 };

const cube = {
  y: 0, passable: false, half: false, quarter: false, hex: false, pyramid: false,
  sphere: false, ramp: false, rampDir: 0, colorRgb: 0x3f9b46, locked: false,
};
const open = { ...cube, passable: true, half: true };
const mine = { ...cube, claimable: true, active: true };
const gate = { ...cube, gate: { adminAddress: "NQ99", authorizedAddresses: ["NQ99"], exitX: 0, exitZ: -4 } };
const teleporter = { ...open, teleporter: { targetRoomId: "elsewhere", targetX: 0, targetZ: 0 } };

describe("a tap does what it looks like", () => {
  let host: HTMLElement;
  let game: Game;
  let log: string[];

  type Tile = Parameters<Game["setObstacles"]>[0][number];

  /** A 17 x 17 room with one door, the player in the middle. */
  function build(blocks: Tile[], signs: { x: number; z: number }[] = []): void {
    game.setSignboards(
      signs.map((s) => ({ ...s, id: `${s.x},${s.z}`, message: "Hi", createdBy: "", createdAt: 0 }))
    );
    game.setObstacles([
      ...blocks,
      ...signs.map((s) => ({ ...open, ...s, signboardId: `${s.x},${s.z}` })),
    ]);
    game.tick(1 / 60);
    game.scene.updateMatrixWorld(true);
  }

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    Object.defineProperty(host, "clientWidth", { get: () => SIZE.w });
    Object.defineProperty(host, "clientHeight", { get: () => SIZE.h });
    game = new Game(host);
    vi.spyOn(game["renderer"].domElement, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, SIZE.w, SIZE.h)
    );
    game["makeAvatar"] = () => new Group();
    game["syncAvatarNameLabelFromState"] = () => {};
    game.applyRoomFromWelcome({
      roomId: "test-room",
      roomBounds: { minX: -8, maxX: 8, minZ: -8, maxZ: 8 },
      doors: [{ x: 5, z: 0, targetRoomId: "hub", spawnX: 0, spawnZ: 0 }],
    });
    game.setSelf(ME, "Me");
    game.setZoomBounds(6, 23);
    game.setZoomFrustumSize(20);
    log = [];
    game.setTileClickHandler((x, z, layer) => void log.push(`walk ${x},${z}${layer ? " on top" : ""}`));
    game.setSignboardHoverHandler((s) => s && log.push(`sign ${s.id}`));
    game.setClaimBlockHandler((x, z) => log.push(`mine ${x},${z}`));
    vi.spyOn(game, "showSelfPlayerActionMessage" as never).mockImplementation(((m: string) =>
      log.push(m)) as never);
  });

  afterEach(() => {
    host.remove();
    localStorage.clear();
  });

  const at = (x: number, z: number, y = 0): { x: number; y: number } =>
    game.getWorldScreenPosition(x, y, z)!;

  /** Finger or mouse down and up at a place in the world, `dx`/`dy` px beside it. */
  function tap(
    [x, z, y]: [number, number, number?],
    { by = "touch", dx = 0, dy = 0 }: { by?: "touch" | "mouse"; dx?: number; dy?: number } = {}
  ): string {
    log = [];
    game["signboardHoverActiveId"] = null;
    game["pathGoal"] = null;
    const p = at(x, z, y);
    for (const type of ["pointerdown", "pointerup"]) {
      game["renderer"].domElement.dispatchEvent(
        new PointerEvent(type, {
          pointerId: 1, pointerType: by, clientX: p.x + dx, clientY: p.y + dy, button: 0, bubbles: true,
        })
      );
    }
    return log.join(", ");
  }

  it("walks to the floor tile under the pointer", () => {
    build([]);
    expect(tap([2, 1])).toBe("walk 2,1");
    expect(tap([-3, 4], { by: "mouse" })).toBe("walk -3,4");
  });

  it("opens the sign itself, not only the floor under it", () => {
    build([], [{ x: 2, z: 2 }]);
    for (const by of ["touch", "mouse"] as const) {
      expect(tap([2, 2, 0.4], { by })).toBe("sign 2,2");
      expect(tap([2, 2], { by })).toBe("sign 2,2");
    }
    expect(tap([1, 1])).toBe("walk 1,1");
  });

  it("leaves a sign alone that is behind what was tapped", () => {
    // Seen from the camera both blocks stand right in front of a sign's floor tile.
    build([{ ...cube, x: -2, z: 4 }, { ...mine, x: 5, z: 5 }], [{ x: -3, z: 3 }, { x: 4, z: 4 }]);
    expect(tap([-2, 4, 0.82])).toMatch(/^walk (-1,4|-2,3)$/);
    expect(tap([5, 5, 0.82])).toContain("mine 5,5");
  });

  it("walks to a teleporter or a door when its light is tapped", () => {
    build([{ ...teleporter, x: -5, z: 0 }]);
    for (const by of ["touch", "mouse"] as const) {
      expect(tap([-5, 0, 1.2], { by })).toBe("walk -5,0");
      expect(tap([5, 0, 1.2], { by })).toBe("walk 5,0");
    }
    // The faint top of the light is not in the way of the floor behind it.
    expect(tap([5, 0, 2.6])).toMatch(/^walk [234],-[123]$/);
  });

  it("does not reach a light through a block, but reaches it before one", () => {
    build([{ ...cube, x: 6, z: 1 }]);
    expect(tap([6, 1, 0.41])).toMatch(/^walk (5,1|6,0)$/);
    build([{ ...cube, x: 4, z: -1 }]);
    expect(tap([5, 0, 1])).toBe("walk 5,0");
  });

  it("walks onto a ramp or a block without collision instead of behind it", () => {
    build([{ ...cube, passable: true, x: 3, z: 3 }, { ...cube, ramp: true, x: -3, z: 3 }]);
    expect(tap([3, 3, 0.8])).toBe("walk 3,3");
    expect(tap([-3, 3, 0.4])).toBe("walk -3,3");
  });

  it("walks to the edge for a tap beside the floor", () => {
    build([]);
    for (const by of ["touch", "mouse"] as const) {
      expect(tap([10, 2], { by })).toBe("walk 8,2");
      expect(tap([-1, 13], { by })).toBe("walk -1,8");
    }
    expect(tap([-40, -40])).toBe("");
  });

  it("walks beside a ball when its corner is tapped, but leaves a closed gate to its own menu", () => {
    build([{ ...cube, sphere: true, x: 3, z: 3 }, { ...gate, x: 0, z: -3 }]);
    expect(tap([3.45, 3.45])).toMatch(/^walk (3,4|4,3)$/);
    expect(tap([0, -3])).toBe("");
    expect(tap([0, -3, 0.4])).toBe("");
  });

  it("gives signs and mining blocks a finger-sized target, only for a finger", () => {
    build([{ ...mine, x: -3, z: 3 }], [{ x: 2, z: 2 }]);
    const justAbove = { dx: 0, dy: -11 };
    expect(tap([2, 2, 0.3], justAbove)).toBe("sign 2,2");
    expect(tap([2, 2, 0.3], { ...justAbove, by: "mouse" })).toBe("walk 1,1");
    // The middle of every tile around them still belongs to the tile.
    for (const [cx, cz] of [[2, 2], [-3, 3]] as const) {
      for (const [dx, dz] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]] as const) {
        expect(tap([cx + dx, cz + dz])).toBe(`walk ${cx + dx},${cz + dz}`);
      }
    }
  });

  it("reaches a mining block past the edge of a plain neighbour, but not a hidden one", () => {
    build([{ ...mine, x: 0, z: 4 }, { ...cube, x: 1, z: 4 }]);
    // On the side of the plain block, right next to the mining block.
    const edge: [number, number, number] = [0.65, 4.41, 0.41];
    expect(tap(edge)).toContain("mine 0,4");
    expect(tap(edge, { by: "mouse" })).toBe("walk 1,3");
    build([{ ...mine, x: 0, z: 4 }, { ...cube, x: 1, z: 5 }, { ...cube, x: 1, z: 5, y: 1 }]);
    expect(tap([0, 4, 0.41])).toBe("walk 1,4");
  });

  it("changes nothing in build mode", () => {
    build([{ ...teleporter, x: -5, z: 0 }], [{ x: 2, z: 2 }]);
    const selected: string[] = [];
    game.setObstacleSelectHandler((x, z) => selected.push(`${x},${z}`));
    game.setBuildMode(true);
    expect(tap([-5, 0, 1.2])).toBe("");
    expect(tap([-5, 0, 2.6])).toBe("");
    expect(tap([2, 2, 0.4])).toBe("");
    expect(selected).toEqual(["-5,0", "-5,0", "2,2"]);
    expect(tap([10, 2])).toBe("");
  });

  it("points the hover at the same tile as the click", () => {
    build([], [{ x: 2, z: 2 }]);
    vi.spyOn(game, "shouldShowPointerTileHover" as never).mockReturnValue(true as never);
    const hover = (p: [number, number, number]): number[] => {
      log = [];
      const { x, y } = at(...p);
      game["renderer"].domElement.dispatchEvent(
        new PointerEvent("pointermove", { pointerId: 1, pointerType: "mouse", clientX: x, clientY: y })
      );
      const o = game["defaultTileHoverOutline"];
      return o.visible ? [o.position.x, o.position.z] : [];
    };
    expect(hover([5, 0, 1.2])).toEqual([5, 0]);
    expect(hover([2, 2, 0.4])).toEqual([2, 2]);
    expect(log).toEqual(["sign 2,2"]);
  });

  describe("on a block without a way up", () => {
    const NO = "I can't move here";
    const wall = { ...cube, x: 3, z: 0 };

    it("walks to the nearest side, and shows that way while the finger is down", () => {
      build([wall]);
      expect(tap([3, 0, 0.41])).toBe("walk 2,0");
      expect(tap([3, 0, 0.41], { by: "mouse" })).toBe("walk 2,0");
      const { x, y } = at(3, 0, 0.41);
      const press = { pointerId: 1, pointerType: "touch", clientX: x, clientY: y, button: 0 };
      game["renderer"].domElement.dispatchEvent(new PointerEvent("pointerdown", press));
      expect(game["lastTerrainPath"]?.at(-1)).toEqual({ x: 2, z: 0, layer: 0 });
    });

    it("takes the side with the shortest way, not the nearest one behind other blocks", () => {
      // The side at 2,0 is walled in, and 3,-1 is a longer way round than 3,1.
      const around = [[1, 0], [2, 1], [2, -1], [0, -1], [1, -1]];
      build([wall, ...around.map(([x, z]) => ({ ...cube, x: x!, z: z! }))]);
      expect(tap([3, 0, 0.7])).toBe("walk 3,1");
    });

    it("shows the route the server takes when two are equally short", () => {
      build([{ ...cube, x: 0, z: 2 }, { ...cube, x: 0, z: 3 }]);
      expect(tap([0, 3, 0.7])).toBe("walk 1,3");
      const theirs = pathfindTerrain(0, 0, 0, 1, 3, 0, game["placedObjects"], new Set(), "test-room");
      expect(game["lastTerrainPath"]).toEqual(theirs);
    });

    it("still walks onto it when there is a ramp", () => {
      build([wall, { ...cube, ramp: true, x: 2, z: 0 }]);
      expect(tap([3, 0, 0.7])).toBe("walk 3,0 on top");
    });

    it("refuses when no side can be reached", () => {
      build([wall, ...[[2, 0], [4, 0], [3, 1], [3, -1]].map(([x, z]) => ({ ...cube, x: x!, z: z! }))]);
      expect(tap([3, 0, 0.82])).toBe(NO);
      expect(game["pathGoal"]).toBeNull();
    });

    it("refuses when you stand beside it, but stops there when you walk past", () => {
      build([{ ...cube, x: 1, z: 0 }]);
      expect(tap([1, 0, 0.7])).toBe(NO);
      const path = [1, 2, 3].map((z) => ({ x: 0, z, layer: 0 as const }));
      const walk = { address: ME, startX: 0, startY: 0, startZ: 0, startAtMs: 0, recvLocalMs: 0, speed: 5 };
      game["selfMoveOrder"] = { ...walk, path };
      expect(tap([1, 0, 0.7])).toBe("walk 0,0");
    });

    it("stays up on a platform when the block stands on it", () => {
      const platform = [2, 3, 4, 5].map((x) => ({ ...cube, x, z: 0 }));
      build([...platform, { ...cube, x: 4, z: 0, y: 1 }]);
      game["selfMesh"]!.position.set(2, 0.82, 0);
      expect(tap([4, 0, 1.3])).toBe("walk 3,0 on top");
    });

    it("leaves gates and Unlock Pads to their own menus", () => {
      const pad = { instanceId: "p", amountLuna: "1", recipient: "", buttonLabel: "", proofMode: "optimistic" as const };
      build([{ ...gate, x: 0, z: -3 }, { ...cube, x: -3, z: 0, unlockPad: pad }]);
      expect(tap([0, -3, 0.4])).toBe("");
      expect(tap([-3, 0, 0.4])).toBe("");
    });

    it("changes nothing in build mode", () => {
      build([wall]);
      game.setBuildMode(true);
      expect(tap([3, 0, 0.41])).toBe("");
    });
  });
});
