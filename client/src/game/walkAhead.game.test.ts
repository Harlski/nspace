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

import { Group } from "three";
import { Game } from "./Game.js";
import { CANVAS_ROOM_ID, HUB_ROOM_ID, getRoomBaseBounds } from "./roomLayouts.js";

const FRAME_MS = 1000 / 60;

describe("your own avatar walks on the click", () => {
  let host: HTMLElement | null = null;
  afterEach(() => {
    vi.useRealTimers();
    host?.remove();
  });

  function standing(o: { answers?: boolean; roomId?: string } = {}) {
    vi.useFakeTimers({ now: 1_800_000_000_000 });
    host = document.createElement("div");
    document.body.appendChild(host);
    const game = new Game(host);
    const roomId = o.roomId ?? HUB_ROOM_ID;
    const enter = () => {
      game.applyRoomFromWelcome({ roomId, roomBounds: getRoomBaseBounds(roomId), doors: [] });
      game["selfAddress"] = "walker";
      game["selfMesh"] ??= new Group();
      game.applyMoveAbort({ address: "walker", x: 0, y: 0, z: 0, vx: 0, vz: 0 });
      game["selfTargetPos"] = new Group().position.clone();
    };
    enter();
    const sent = vi.fn(() => true);
    game.setTileClickHandler(sent);
    game.setServerAnswersClicks(o.answers ?? true);
    return {
      game,
      sent,
      enter,
      x: () => game["selfMesh"]!.position.x,
      click: (x: number) => game["commitResolvedWalkGoal"]({ ft: { x, y: 0 }, layer: 0 }),
      run: (ms: number) => {
        for (let t = 0; t < ms; t += FRAME_MS) {
          vi.advanceTimersByTime(FRAME_MS);
          game.tick(FRAME_MS / 1000);
        }
      },
      order: (walkId: number, to: number) =>
        game.applyMoveOrder({
          address: "walker",
          startX: 0,
          startZ: 0,
          startAtMs: Date.now(),
          serverNowMs: Date.now(),
          speed: 5,
          walkId,
          path: Array.from({ length: to }, (_, i) => ({ x: i + 1, z: 0, layer: 0 as const })),
        }),
    };
  }

  it("before the answer, while everything the server checks goes by its own place", () => {
    const w = standing();
    w.click(6);
    expect(w.sent).toHaveBeenCalledWith(6, 0, 0, 1);
    w.run(400);
    expect(w.x()).toBeGreaterThan(1.7);
    expect(w.game.getSelfPosition()).toMatchObject({ x: 0, z: 0 });
    w.order(1, 6);
    w.game.applyMoveAck({ type: "moveAck", seq: 1, walkId: 1 });
    w.run(1000);
    expect(w.x()).toBe(6);
    expect(w.game.getSelfPosition()!.x).toBeLessThan(5.2);
    w.run(500);
    expect(w.game.getSelfPosition()).toMatchObject({ x: 6, z: 0 });
  });

  it("not when the server does not answer clicks, or walks another way than we expect", () => {
    for (const o of [{ answers: false }, { roomId: CANVAS_ROOM_ID }]) {
      const w = standing(o);
      expect(w.click(3)).toBe("sent");
      w.run(300);
      expect(w.x()).toBe(0);
      host?.remove();
    }
  });

  it("after a refusal only once the server has let a click through again", () => {
    const w = standing();
    w.click(6);
    w.run(200);
    w.game.applyMoveAck({ type: "moveAck", seq: 1 });
    w.run(500);
    expect(w.x()).toBe(0);
    w.click(6);
    w.run(300);
    expect(w.x()).toBe(0);
    w.game.applyMoveAck({ type: "moveAck", seq: 2, walkId: 1 });
    w.click(4);
    w.run(300);
    expect(w.x()).toBeGreaterThan(1);
  });

  it.each([
    ["an unanswered", 600],
    ["an answered", 600],
    ["a seemingly finished", 5000],
  ])("asks for %s walk again after a reconnect", (kind, ms) => {
    const w = standing();
    w.click(6);
    if (kind === "an answered") {
      w.order(1, 6);
      w.game.applyMoveAck({ type: "moveAck", seq: 1, walkId: 1 });
    }
    w.run(ms);
    const before = w.x();
    w.enter();
    expect(w.x()).toBe(0);
    w.game.resumeWalk();
    expect(w.sent).toHaveBeenLastCalledWith(6, 0, 0, 2);
    expect(w.x()).toBe(before);
    w.order(1, 6);
    w.game.applyMoveAck({ type: "moveAck", seq: 2, walkId: 1 });
    for (let i = 0; i < 90; i++) {
      const x = w.x();
      w.run(FRAME_MS);
      expect(w.x() - x).toBeGreaterThan(-0.02);
      expect(w.x() - x).toBeLessThan(0.12);
    }
    expect(w.x()).toBe(6);
  });

  it("asks for the last click after a reconnect, also when it could not be sent", () => {
    const w = standing();
    w.click(6);
    w.run(600);
    w.sent.mockReturnValue(false);
    w.click(4);
    w.click(2);
    w.sent.mockReturnValue(true);
    w.enter();
    w.game.resumeWalk();
    expect(w.sent.mock.calls.slice(3)).toEqual([[2, 0, 0, 4]]);
    w.order(1, 2);
    w.game.applyMoveAck({ type: "moveAck", seq: 4, walkId: 1 });
    w.run(1500);
    expect(w.x()).toBe(2);
    w.enter();
    w.game["selfTargetPos"]!.set(2, 0, 0);
    w.game.resumeWalk();
    expect(w.sent).toHaveBeenCalledTimes(4);
  });

  it.each([
    ["an unanswered", 1],
    ["an answered", 0],
  ])("too far from the server's place, %s walk is asked for again %i times", (kind, times) => {
    const w = standing();
    w.click(6);
    if (kind === "an answered") {
      w.order(1, 6);
      w.game.applyMoveAck({ type: "moveAck", seq: 1, walkId: 1 });
      w.run(200);
    }
    w.game["selfMesh"]!.position.x = 9;
    w.enter();
    w.game["selfMesh"]!.position.x = 0;
    w.sent.mockClear();
    w.game.resumeWalk();
    expect(w.sent).toHaveBeenCalledTimes(times);
    expect(w.x()).toBe(0);
    w.run(400);
    expect(w.x()).toBeCloseTo(times * 2, 0);
  });

  it("asks for nothing after a reconnect when the walk was over", () => {
    const w = standing();
    w.order(1, 2);
    w.run(800);
    w.enter();
    w.game["selfTargetPos"]!.set(2, 0, 0);
    w.game.resumeWalk();
    expect(w.sent).not.toHaveBeenCalled();
  });
});
