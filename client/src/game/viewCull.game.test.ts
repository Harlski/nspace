import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const draws = vi.hoisted(() => ({ count: 0 }));

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = (scene: import("three").Scene): void => {
      scene.updateMatrixWorld();
      draws.count++;
    };
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import {
  BoxGeometry,
  Group,
  Mesh,
  OrthographicCamera,
  Points,
  type BufferAttribute,
} from "three";
import { Game } from "./Game.js";
import { ViewCull } from "./viewCull.js";

const FAR = 11;
const cube = {
  passable: false,
  half: false,
  quarter: false,
  hex: false,
  pyramid: false,
  sphere: false,
  ramp: false,
  rampDir: 0,
};
const mine = { x: FAR, z: FAR, y: 0, ...cube, claimable: true, active: true };
const sign = { x: FAR, z: FAR - 1, y: 0, ...cube, half: true, signboardId: "s1" };

describe("sparkles and signs outside the view", () => {
  let host: HTMLElement;
  let game: Game;
  let now = 1000;

  beforeEach(() => {
    vi.spyOn(performance, "now").mockImplementation(() => now);
    host = document.createElement("div");
    document.body.appendChild(host);
    game = new Game(host);
    game.applyRoomFromWelcome({
      roomId: "player-room",
      roomBounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 },
      doors: [],
    });
    game.setZoomFrustumSize(6);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    host.remove();
  });

  function run(ticks: number, hz = 60): number {
    const before = draws.count;
    for (let i = 0; i < ticks; i++) {
      now += 1000 / hz;
      game.tick(1 / hz);
    }
    return draws.count - before;
  }

  function lookAt(x: number, z: number): void {
    game.setCameraLookAtTarget(x, 0, z, { instant: true });
  }

  function settleFarFrom(blocks: Parameters<Game["setObstacles"]>[0]): void {
    game.setObstacles(blocks);
    lookAt(-FAR, -FAR);
    run(120);
  }

  function sparkles(): Points {
    for (const g of game["blockMeshes"].values()) {
      const p = g.userData.mineableSparklePoints as Points | undefined;
      if (p) return p;
    }
    throw new Error("no sparkles");
  }

  it.each([
    ["a gold block", mine],
    ["a sign", sign],
  ])("redraws about 30 times a second only while %s is in view", (_name, block) => {
    settleFarFrom([block]);
    const away = run(60);
    // Changes that never asked for a redraw still show within a tenth of a second.
    expect(away).toBeGreaterThanOrEqual(8);
    expect(away).toBeLessThanOrEqual(11);
    lookAt(FAR, FAR);
    expect(run(1)).toBe(1);
    for (const hz of [60, 75, 90, 120, 144]) {
      const inOneSecond = run(hz, hz);
      expect(inOneSecond).toBeGreaterThanOrEqual(29);
      expect(inOneSecond).toBeLessThanOrEqual(38);
    }
    lookAt(-FAR, -FAR);
    run(30);
    expect(run(60)).toBeLessThanOrEqual(11);
  });

  it("shows sparkles at the right moment of their motion on the first frame in view", () => {
    settleFarFrom([mine]);
    const pts = sparkles();
    const positions = pts.geometry.getAttribute("position") as BufferAttribute;
    const uploads = positions.version;
    run(30);
    expect(positions.version).toBe(uploads);
    lookAt(FAR, FAR);
    expect(run(1)).toBe(1);
    expect(positions.version).toBe(uploads + 1);
    expect(pts.rotation.y).toBeCloseTo(game["mineableSparkleAnimTime"] * 0.38, 10);
  });

  it.each([
    [true, 1],
    [false, 60],
  ])("with reduced motion %s shows %i different pictures of sparkles and signs in a second", (reduced, pictures) => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: reduced } as MediaQueryList);
    settleFarFrom([mine, sign]);
    lookAt(FAR, FAR);
    run(30);
    const group = [...game["blockMeshes"].values()].find((g) => g.userData.signpostGlowMat)!;
    const positions = sparkles().geometry.getAttribute("position") as BufferAttribute;
    const seen = new Set<string>();
    for (let f = 0; f < 60; f++) {
      run(1);
      seen.add([positions.getX(0), sparkles().rotation.y, group.userData.signpostGlowMat.emissiveIntensity].join());
    }
    expect(seen.size).toBe(pictures);
    expect(group.userData.signpostGlowMat.emissiveIntensity).toBeGreaterThan(0.05);
  });

  it("keeps every sparkle inside the bounds used to skip it", () => {
    settleFarFrom([mine]);
    lookAt(FAR, FAR);
    const pts = sparkles();
    const positions = pts.geometry.getAttribute("position") as BufferAttribute;
    let widest = 0;
    for (let f = 0; f < 200; f++) {
      run(1);
      for (let i = 0; i < positions.count; i++) {
        widest = Math.max(
          widest,
          Math.hypot(positions.getX(i), positions.getY(i), positions.getZ(i))
        );
      }
    }
    expect(widest).toBeGreaterThan(0);
    expect(widest).toBeLessThanOrEqual(pts.geometry.boundingSphere!.radius + 1e-6);
  });

  function standStill(): void {
    // Draws nothing, so any text or shape call is fine.
    const ctx = new Proxy(
      { measureText: (t: string) => ({ width: t.length * 8 }) } as Record<string, unknown>,
      { get: (o, k) => o[k as string] ?? (() => ({ addColorStop: () => {} })), set: () => true }
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
    const self = new Group();
    self.userData.address = "me";
    self.position.set(-FAR, 0, -FAR);
    game.scene.add(self);
    game["selfMesh"] = self;
    game["selfAddress"] = "me";
    lookAt(-FAR, -FAR);
    run(120);
  }

  it("draws nothing in an idle room, and only the frames a moving thing in view needs", () => {
    standStill();
    expect(run(60)).toBe(0);

    game.setAttentionMarkers([
      { x: -FAR, z: -FAR, colorRgb: 0xff0000, sizePercent: 100, hoverHeight: 0 },
    ]);
    expect(run(60)).toBe(60);
    game.setAttentionMarkers([
      { x: FAR, z: FAR, colorRgb: 0xff0000, sizePercent: 100, hoverHeight: 0 },
    ]);
    run(30);
    expect(run(60)).toBe(0);
  });

  it("draws typing dots once per step, and once more when they go", () => {
    standStill();
    const typing = (on: boolean): void =>
      game["syncTypingIndicatorForGroup"](game["selfMesh"]!, {
        address: "me",
        chatTyping: on,
      } as Parameters<Game["syncTypingIndicatorForGroup"]>[1]);
    typing(true);
    expect(run(1)).toBe(1);
    const inTwoSeconds = run(120);
    expect(inTwoSeconds).toBeGreaterThanOrEqual(5);
    expect(inTwoSeconds).toBeLessThanOrEqual(6);
    typing(false);
    expect(run(60)).toBe(1);
  });

  it("draws a chat bubble when it appears, while it fades, and when it is gone", () => {
    standStill();
    game.showChatBubble("me", "hello");
    expect(run(1)).toBe(1);
    expect(run(240)).toBe(0);
    // An image that loads into the bubble later.
    game["chatBubbleByAddress"].get("me")!.texture.needsUpdate = true;
    expect(run(10)).toBe(1);
    run(50);
    const opacity = (): number | undefined =>
      game["chatBubbleByAddress"].get("me")?.material.opacity;
    let fading = 0;
    for (let i = 0; i < 60 && opacity() !== undefined; i++) {
      const drawn = run(1);
      const o = opacity();
      if (o === undefined || o < 1) {
        fading++;
        expect(drawn).toBe(1);
      }
    }
    expect(fading).toBeGreaterThan(30);
    run(30);
    expect(run(60)).toBe(0);
  });

  /** Something slow that moves as long as `on` is true. */
  function ambience(): { on: boolean } {
    const state = { on: true };
    game.addFrameHook(() => {
      if (state.on) game.overlayView().requestAmbientFrame();
      return false;
    });
    return state;
  }

  it("shares one clock between signs, sky and snow", () => {
    settleFarFrom([sign]);
    lookAt(FAR, FAR);
    ambience();
    ambience();
    run(60);
    expect(run(60)).toBe(30);
  });

  it("always draws the last state of something slow, and stops with it", () => {
    standStill();
    const slow = ambience();
    run(60);
    expect(run(60)).toBe(30);
    slow.on = false;
    run(2);
    expect(run(60)).toBe(0);

    // It moves right after a picture: it waits for its turn, but is not forgotten.
    game["requestRender"]();
    run(1);
    slow.on = true;
    expect(run(1)).toBe(0);
    slow.on = false;
    expect(run(60)).toBe(1);
  });

  /** Only a sign glows in view; leaves off on a tick that draws nothing. */
  function calm(): void {
    standStill();
    game.setObstacles([{ ...sign, x: -FAR, z: -FAR + 2 }]);
    run(120);
    expect(run(60)).toBe(30);
    if (run(1) === 0) run(1);
    expect(run(1)).toBe(0);
    run(1);
  }

  it.each<[string, () => void]>([
    ["an input that changes the picture", () => game["requestRender"]()],
    ["a chat bubble", () => game.showChatBubble("me", "hello")],
    [
      "typing dots",
      () =>
        game["syncTypingIndicatorForGroup"](game["selfMesh"]!, {
          address: "me",
          chatTyping: true,
        } as Parameters<Game["syncTypingIndicatorForGroup"]>[1]),
    ],
  ])("draws %s on the very next frame of a calm room", (_name, change) => {
    calm();
    change();
    expect(run(1)).toBe(1);
  });

  it("draws every frame of a calm room while somebody walks, and calms down after", () => {
    calm();
    const other = new Group();
    other.position.set(-FAR, 0, -FAR);
    game["others"].set("other", other);
    game["targetPos"].set("other", other.position.clone());
    expect(run(60)).toBe(30);
    game["targetPos"].get("other")!.x += 3;
    expect(run(20)).toBe(20);
    run(120);
    expect(run(60)).toBe(30);

    // Your own avatar, also when it starts before the server answers.
    game["selfTargetPos"] = game["selfMesh"]!.position.clone();
    game["selfTargetPos"].x += 3;
    game["selfServerVx"] = 5;
    expect(run(20)).toBe(20);
  });

  it("keeps redrawing for a bouncing marker in view and for an easing camera", () => {
    settleFarFrom([sign]);
    game.setAttentionMarkers([
      { x: -FAR, z: -FAR, colorRgb: 0xff0000, sizePercent: 100, hoverHeight: 0 },
    ] as unknown as Parameters<Game["setAttentionMarkers"]>[0]);
    run(30);
    expect(run(60)).toBe(60);
    game.setAttentionMarkers([]);
    run(60);
    // The follow camera eases into place without asking for redraws.
    for (let i = 0; i < 20; i++) {
      game["cameraLookAt"].x += 0.001;
      game["applyCameraPose"]();
      expect(run(1)).toBe(1);
    }
  });
});

describe("ViewCull", () => {
  function cullAt(): ViewCull {
    const camera = new OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
    camera.position.set(0, 0, 50);
    const cull = new ViewCull();
    cull.setCamera(camera);
    return cull;
  }

  it("sees a tall object by its geometry, not its origin", () => {
    const cull = cullAt();
    const g = new Group();
    const tower = new Mesh(new BoxGeometry(1, 8, 1));
    tower.position.y = 4;
    g.add(tower);
    g.position.y = -12;
    expect(cull.sees(g)).toBe(true);
    g.position.y = -30;
    expect(cull.sees(g)).toBe(false);
  });

  it("ignores hidden parts and never skips what the renderer always draws", () => {
    const cull = cullAt();
    const box = new Mesh(new BoxGeometry(1, 1, 1));
    box.visible = false;
    expect(cull.sees(box)).toBe(false);
    box.visible = true;
    box.position.x = 40;
    expect(cull.sees(box)).toBe(false);
    box.frustumCulled = false;
    expect(cull.sees(box)).toBe(true);
  });
});
