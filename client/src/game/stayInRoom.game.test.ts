import { afterEach, describe, expect, it, vi } from "vitest";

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

import * as THREE from "three";
import type { ObstacleTile } from "../net/ws.js";
import { Game } from "./Game.js";
import { PIXEL_ROOM_ID } from "./roomLayouts.js";

const ROOM = "abc123";
const roomBounds = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
type Floor = Parameters<Game["applyWelcomeFloorPayload"]>[0];
type Welcome = { obstacles: ObstacleTile[]; floor: Floor; unlocked?: string[] };

const block = (x: number, z: number, more: Partial<ObstacleTile> = {}): ObstacleTile =>
  ({ x, z, y: 0, passable: false, half: false, colorRgb: 0x445566, ...more }) as ObstacleTile;
const pad = (x: number, z: number, instanceId: string): ObstacleTile =>
  block(x, z, { unlockPad: { amountLuna: "1", recipient: "r", buttonLabel: "Open", proofMode: "optimistic", instanceId } });

const hosts: HTMLElement[] = [];
afterEach(() => hosts.splice(0).forEach((h) => h.remove()));

function newGame(): Game {
  const host = document.body.appendChild(document.createElement("div"));
  hosts.push(host);
  return new Game(host);
}

/** In the order of the `welcome` in `main.ts`. */
function take(game: Game, w: Welcome, stay: boolean): void {
  if (stay) game.stayInRoom();
  else {
    game.applyRoomFromWelcome({ roomId: ROOM, roomBounds, doors: [], floorFollows: true });
    game["selfAddress"] = "me";
    // Avatars and name labels need a 2D canvas, which jsdom does not have.
    game["selfMesh"] = new THREE.Group();
  }
  game.applyWelcomeFloorPayload(w.floor);
  game.setObstacles(w.obstacles);
  game.setUnlockedPadInstanceIds(w.unlocked ?? []);
  for (let i = 0; i < 40; i++) game["processMeshBuildBudget"]();
}

/** What can be seen and walked on. */
function world(game: Game) {
  const sorted = <T>(m: Iterable<T>): T[] => [...m].sort((a, b) => (String(a) < String(b) ? -1 : 1));
  return {
    blocks: sorted(game["placedObjects"]),
    blocked: sorted(game["blockingTileKeys"]),
    meshes: sorted(
      [...game["blockMeshes"]].map(([k, g]) => JSON.stringify([k, g.position, g.userData.blockMeta, g.userData.unlockPadUnlocked]))
    ),
    instanced: sorted(game["instancedBlockTileKeys"]),
    instances: sorted(
      game["instancedBlockMeshes"].map((m) => JSON.stringify([m.userData.instancedBlockBatchKey, [...m.instanceMatrix.array]]))
    ),
    floor: sorted(game["walkableFloorTiles"]).map(([k, t]) => [k, t]),
    colors: sorted(game["baseFloorColorByKey"]),
    noWalk: sorted(game["noWalkFloorKeys"]),
  };
}

const before: Welcome = {
  obstacles: [
    block(1, 0),
    block(2, 0),
    block(2, 0, { y: 1, colorRgb: 0xff0000 }),
    block(3, 0, { half: true }),
    block(4, 0, { ramp: true, rampDir: 1 }),
    block(5, 0, { sphere: true }),
    pad(-3, 3, "one"),
    pad(-5, 3, "two"),
  ],
  floor: {
    extraFloorTiles: [{ x: 10, z: 0 }, { x: 11, z: 0, colorRgb: 0x00ff00 }],
    baseFloorColorTiles: [{ x: 0, z: 5, colorRgb: 0x123456 }],
    removedBaseFloorTiles: [{ x: -8, z: -8 }],
    noWalkFloorTiles: [{ x: 0, z: 6 }],
  },
  unlocked: ["two"],
};
/** Others built, moved, painted and removed, and our payment for a pad came through. */
const after: Welcome = {
  obstacles: [
    block(1, 0),
    block(2, 0, { colorRgb: 0x0000ff }),
    block(3, 0, { half: true, passable: true }),
    block(4, 0, { ramp: true, rampDir: 3 }),
    block(6, 0, { sphere: true }),
    block(0, 7, { hex: true }),
    pad(-3, 3, "one"),
    pad(-5, 3, "two"),
  ],
  floor: {
    extraFloorTiles: [{ x: 11, z: 0, colorRgb: 0xff00ff }, { x: 9, z: 0 }],
    baseFloorColorTiles: [{ x: 1, z: 5, colorRgb: 0x654321 }],
    removedBaseFloorTiles: [{ x: -7, z: -8 }],
    noWalkFloorTiles: [{ x: 0, z: 4 }],
  },
  unlocked: ["one", "two"],
};

describe("a room that stays up over a lost connection", () => {
  it("is the same as after a new entry, block by block and tile by tile", () => {
    const stayed = newGame();
    take(stayed, before, false);
    const old = world(stayed);
    take(stayed, after, true);
    const entered = newGame();
    take(entered, after, false);
    expect(world(stayed)).toEqual(world(entered));
    expect(world(stayed)).not.toEqual(old);
    expect(stayed["blockMeshes"].get("-3,3,0")?.userData.unlockPadUnlocked).toBe(true);
    take(stayed, before, true);
    expect(world(stayed)).toEqual(old);
  });

  it("keeps the blocks that did not change, the view and the selection", () => {
    const game = newGame();
    take(game, before, false);
    game.setBuildMode(true);
    game.setZoomFrustumSize(7);
    game.setSelectedBlockKey("3,0,0");
    const one = game["blockMeshes"].get("-3,3,0")!;
    const two = game["blockMeshes"].get("-5,3,0")!;
    const zoom = game.getZoomFrustumSize();
    take(game, { ...before, obstacles: before.obstacles.filter((b) => b.x !== -3) }, true);
    expect(one.parent).toBeNull();
    expect(game["blockMeshes"].get("-5,3,0")).toBe(two);
    expect(two.parent).toBe(game["scene"]);
    expect(game.getZoomFrustumSize()).toBe(zoom);
    expect(game["selectionOutline"].visible).toBe(true);
    expect(game.getSelectedBlockTile()).toEqual({ x: 3, z: 0, y: 0 });
  });

  it("is only for the same ordinary room, once it is fully there", () => {
    const game = newGame();
    take(game, before, false);
    const same = { roomId: ROOM, roomBounds, doors: [] };
    expect(game.canStayInRoom(same)).toBe(true);
    expect(game.canStayInRoom({ ...same, roomId: "other1" })).toBe(false);
    expect(game.canStayInRoom({ ...same, roomBounds: { ...roomBounds, maxX: 9 } })).toBe(false);
    expect(game.canStayInRoom({ ...same, doors: [{ x: 0, z: 0 }] })).toBe(false);
    game.beginRoomBlockPhaseIn();
    expect(game.canStayInRoom(same)).toBe(false);
    game.skipRoomBlockPhaseIn();
    expect(game.canStayInRoom(same)).toBe(true);
    game.setRoomChangePending(true);
    expect(game.canStayInRoom(same)).toBe(false);
    // Not entered here: some of these rooms draw on a 2D canvas.
    const stays = (roomId: string): boolean => {
      Object.assign(game, { roomId });
      return game.canStayInRoom({ roomId, roomBounds, doors: [] });
    };
    game.setRoomChangePending(false);
    expect(["other1", "hub", "chamber"].filter(stays)).toHaveLength(3);
    const own = [PIXEL_ROOM_ID, "canvas", "tutorial", "cosmetic-gallery", "directory", "field", "wc-match-1", "land", "dev-wilds", "dev-wilds-overspace"];
    expect(own.filter(stays)).toEqual([]);
  });
});

describe("a room that waits while its player is in a game", () => {
  const home = { roomId: ROOM, roomBounds, doors: [] };

  it("stays as it was, and what changed meanwhile is put right on the way back", () => {
    const game = newGame();
    take(game, before, false);
    const old = world(game);
    const two = game["blockMeshes"].get("-5,3,0")!;
    game.leaveAside("game-world-o123");
    expect([game.isLeftAside(), game.getRoomId()]).toEqual([true, "game-world-o123"]);
    // Who is in the game does not show up in the room.
    game.syncState([{ address: "other", displayName: "Other", x: 0, z: 0, y: 0, vx: 0, vz: 0 } as never]);
    expect(game["others"].size).toBe(0);
    expect(world(game)).toEqual(old);

    expect(game.comeBackTo(home)).toBe(true);
    expect([game.isLeftAside(), game.getRoomId()]).toEqual([false, ROOM]);
    take(game, after, true);
    const entered = newGame();
    take(entered, after, false);
    expect(world(game)).toEqual(world(entered));
    expect(game["blockMeshes"].get("-5,3,0")).toBe(two);
  });

  it("is not built again when nothing changed", () => {
    const game = newGame();
    take(game, before, false);
    game.leaveAside("game-world-o123");
    game.comeBackTo(home);
    const floor = vi.spyOn(game as never, "syncWalkableFloorMeshes" as never);
    const blocks = vi.spyOn(game as never, "syncBlockMeshes" as never);
    game.stayInRoom();
    game.applyWelcomeFloorPayload(before.floor);
    game.setObstacles(before.obstacles);
    expect(floor).not.toHaveBeenCalled();
    expect(blocks).not.toHaveBeenCalled();
  });

  it("is let go when the way leads elsewhere, and is only for whoever left it", () => {
    const game = newGame();
    take(game, before, false);
    expect(game.comeBackTo(home)).toBe(false);
    game.leaveAside("game-world-o123");
    expect(game.comeBackTo({ ...home, roomId: "other1" })).toBe(false);
    expect(game.isLeftAside()).toBe(false);
  });
});
