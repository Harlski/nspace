import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import type { HallRun } from "../hallTypes.js";
import type { Dir, Tile } from "./shared/hops.js";
import { WAYS } from "./shared/hops.js";
import { Steer } from "./steer.js";
import { WorldGame, type Told, type WorldKit } from "./world.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));

const HOP = 150;
/** A road: up, and at `z` = -4 to the right. */
const ROAD = new Set([...Array.from({ length: 5 }, (_, i) => `0,${-i}`), ...Array.from({ length: 5 }, (_, i) => `${i},-4`)]);

class Road extends WorldGame {
  readonly corners = true;
  protected begin(): void {}
  protected draw(): void {}
  protected finale(): void {}
  protected figure(): never {
    return { reset: () => {}, dispose: () => {}, walk: () => {}, show: () => {} } as never;
  }
  protected stands(x: number, z: number): boolean {
    return ROAD.has(`${x},${z}`);
  }
  protected leads(from: Tile, dir: Dir): (Tile & { ms: number }) | null {
    const to = { x: from.x + WAYS[dir]!.x, z: from.z + WAYS[dir]!.z };
    return this.stands(to.x, to.z) ? { ...to, ms: HOP } : null;
  }
  get spot(): string {
    return `${this.track.last.x},${this.track.last.z}`;
  }
}

let clock = 0;
const canvas = (): HTMLCanvasElement => Object.assign(document.createElement("canvas"), { setPointerCapture: () => {} });

function setup(phase: "go" | "ready" | "gather" = "go"): { game: Road; began(): void; steer: Steer; press(code: string): void; let(code: string): void; go(ms: number): void; mouse(type: string, x: number, z: number, kind?: string): void; pressed: ReturnType<typeof vi.fn> } {
  const stage = {
    scene: new THREE.Scene(), canvas: canvas(), w: 800, h: 600, still: false, tilt: { yaw: 0, pitch: 0 }, target: { x: 0, y: 0, z: 0, dist: 20 }, insets: {}, sky: { frame: () => {} },
    // A pixel is a hundredth of a tile.
    ground: (x: number, y: number) => ({ x: x / 100, z: y / 100 }),
  };
  let game: Road | null = null;
  const pressed = vi.fn();
  const steer = new Steer(stage as never, { tap: (on, x, y) => game!.tap(on, x, y), touched: () => {}, pressed });
  game = new Road({ stage, ear: { reset: () => {} }, steer, act: () => {}, watched: false, ends: () => 0 } as unknown as WorldKit);
  const view = { t: 0, heard: 0, who: [{ a: "ADA", h: [-1e6, 0, 0, 0], out: null, down: 0 }] } satisfies Told;
  const take = (phase: string, t: number | null): void =>
    game!.take({ id: 1, game: "long-run", mode: "alone", phase, leftMs: 0, players: [{ address: "ADA", name: "Ada", me: true, out: false, points: 0, gained: 0 }], view: { ...view, t } } as unknown as HallRun, clock);
  take(phase, phase === "go" ? 0 : null);
  const key = (type: string, code: string): void => void window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }));
  const go = (ms: number): void => {
    for (const end = clock + ms; clock < end; ) {
      clock = Math.min(end, clock + 10);
      game!.frame(clock);
    }
  };
  go(10);
  return {
    game, steer, pressed, go, began: () => take("go", 0), press: (c) => key("keydown", c), let: (c) => key("keyup", c),
    mouse: (type, x, z, kind = "mouse") => void stage.canvas.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: kind, clientX: x * 100, clientY: z * 100, cancelable: true })),
  };
}

describe("saying where to go", () => {
  beforeEach(() => {
    clock = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("turns at the corner, however early the other key is pressed while the first one is held", () => {
    for (const early of [10, 60, 140, 200, 320, 450]) {
      const s = setup();
      s.press("KeyW");
      // The corner is under their feet after four hops.
      s.go(4 * HOP - early);
      s.press("KeyD");
      s.go(early + 2 * HOP);
      expect(s.game.spot, `${early} ms early`).toMatch(/^[123],-4$/);
      s.steer.dispose();
    }
  });

  it("goes on to the corner when they have let go of the first key, and turned a tile too early", () => {
    const s = setup();
    s.press("KeyW");
    s.go(3 * HOP - 60);
    s.let("KeyW");
    s.press("KeyD");
    s.go(4 * HOP);
    expect(s.game.spot).toMatch(/^[123],-4$/);
    s.steer.dispose();
  });

  it("forgets a press that never led anywhere", () => {
    const s = setup();
    s.press("KeyD");
    s.let("KeyD");
    s.go(400);
    s.press("KeyW");
    s.let("KeyW");
    s.go(4 * HOP);
    expect(s.game.spot).toBe("0,-1");
    s.steer.dispose();
  });

  it("does two quick presses one after the other", () => {
    const s = setup();
    for (const _ of [1, 2, 3]) {
      s.press("KeyW");
      s.let("KeyW");
      s.go(40);
    }
    s.go(4 * HOP);
    expect(s.game.spot).toBe("0,-3");
    s.steer.dispose();
  });

  it("loses none of six quick presses", () => {
    const { game, press, let: up, go } = setup();
    for (const key of ["KeyW", "KeyW", "KeyW", "KeyW", "KeyD", "KeyD"]) {
      press(key);
      go(50);
      up(key);
      go(60);
    }
    go(600);
    expect(game.spot).toBe("2,-4");
  });

  it("loses none that come quicker than the steps, where a game remembers more of them", () => {
    const { game, steer, press, let: up, go } = setup();
    Object.assign(steer, { ahead: 6, keeps: 800 });
    for (const key of ["KeyW", "KeyW", "KeyW", "KeyW", "KeyD", "KeyD"]) {
      press(key);
      go(20);
      up(key);
      go(40);
    }
    go(900);
    expect(game.spot).toBe("2,-4");
    steer.dispose();
  });

  it("drops the presses that wait after a mistake, and not the key that is still held", () => {
    const { game, steer, press, let: up, go } = setup();
    Object.assign(steer, { ahead: 16, keeps: 2000 });
    for (const _ of [1, 2, 3]) {
      press("KeyW");
      up("KeyW");
    }
    go(30);
    steer.skip();
    go(4 * HOP);
    expect(game.spot, "dropped").toBe("0,-1");
    press("KeyW");
    steer.skip();
    go(HOP + 60);
    expect(game.spot, "still held").not.toBe("0,-1");
    steer.dispose();
  });

  it("takes one press for one step where a second one costs something, however long it is", () => {
    const { game, steer, press, let: up, go } = setup();
    Object.assign(steer, { patience: Infinity, swipe: Infinity });
    press("KeyW");
    go(3000);
    up("KeyW");
    go(300);
    expect(game.spot).toBe("0,-1");
    steer.dispose();
  });

  it("takes a longer hold for a second step where one too many costs something", () => {
    const { game, steer, press, let: up, go } = setup();
    steer.patience = 320;
    press("KeyW");
    go(270);
    up("KeyW");
    go(300);
    expect(game.spot, "one press, one step").toBe("0,-1");
    press("KeyW");
    go(340);
    expect(game.spot, "held").toBe("0,-3");
  });

  it("takes a swipe for one step, however slow it is, and goes on and on under a finger that stays", () => {
    const { game, steer, mouse, go } = setup();
    const swipe = (ms: number): void => {
      mouse("pointerdown", 2, 2, "touch");
      go(20);
      mouse("pointermove", 2, 1.6, "touch");
      go(ms - 20);
      mouse("pointerup", 2, 1.6, "touch");
    };
    swipe(270);
    go(400);
    expect(game.spot, "a slow one").toBe("0,-1");
    swipe(60);
    go(80);
    swipe(60);
    go(400);
    expect(game.spot, "two quick ones").toBe("0,-3");
    steer.dispose();
    const held = setup();
    held.mouse("pointerdown", 2, 2, "touch");
    held.mouse("pointermove", 2, 1.6, "touch");
    held.go(300 + 2.5 * HOP);
    expect(held.game.spot, "held").toBe("0,-4");
    held.steer.dispose();
  });

  it("answers a mouse when it goes down, and follows it while the button is held", () => {
    const s = setup();
    s.mouse("pointerdown", 0, -2);
    expect(s.pressed).toHaveBeenCalledOnce();
    s.go(20);
    expect(s.game.spot, "before the button is up").toBe("0,-1");
    s.mouse("pointermove", 2, -4);
    s.go(8 * HOP);
    expect(s.game.spot).toBe("2,-4");
    s.mouse("pointerup", 2, -4);
    // Without the button it leads nobody.
    s.mouse("pointermove", 0, 0);
    s.go(4 * HOP);
    expect(s.game.spot).toBe("2,-4");
    s.steer.dispose();
  });

  it("answers a finger when it goes up again, also after a moment", () => {
    const s = setup();
    s.mouse("pointerdown", 0, -2, "touch");
    expect(s.pressed).toHaveBeenCalledOnce();
    s.go(500);
    expect(s.game.spot).toBe("0,0");
    s.mouse("pointerup", 0, -2, "touch");
    s.go(4 * HOP);
    expect(s.game.spot).toBe("0,-2");
    s.steer.dispose();
  });

  it("keeps what is pressed or tapped before it begins, when nobody counts down", () => {
    const keys = setup("gather");
    for (const _ of [1, 2]) {
      keys.press("KeyW");
      keys.let("KeyW");
      keys.go(300);
    }
    expect(keys.game.spot).toBe("0,0");
    keys.began();
    keys.go(4 * HOP);
    expect(keys.game.spot).toBe("0,-2");
    keys.steer.dispose();

    const mouse = setup("ready");
    mouse.mouse("pointerdown", 0, -3);
    mouse.mouse("pointerup", 0, -3);
    mouse.go(700);
    mouse.began();
    mouse.go(5 * HOP);
    expect(mouse.game.spot).toBe("0,-3");
    mouse.steer.dispose();
  });

  it("goes to the nearest tile on the way when a tap is beside the floor", () => {
    const s = setup();
    s.mouse("pointerdown", 0, -7);
    s.mouse("pointerup", 0, -7);
    s.go(8 * HOP);
    expect(s.game.spot).toBe("0,-4");
    s.steer.dispose();
  });
});
