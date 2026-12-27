import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

vi.mock("three", async (importOriginal) => {
  const THREE = await importOriginal<typeof import("three")>();
  class MockWebGLRenderer {
    domElement = document.createElement("canvas");
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  }
  return { ...THREE, WebGLRenderer: MockWebGLRenderer };
});

import { Game } from "./Game.js";
import { loadIdenticonTexture, peekIdenticonTexture } from "./identiconTexture.js";
import type { PlayerState } from "../types.js";

/** Pictures still decoding; tests decide when they arrive. */
let decoding: Array<() => void> = [];
/** Every picture started since the test began. */
let drawn = 0;
let run = 0;

/** New addresses for each test: the cache lives as long as the module. */
const addr = (i: number): string =>
  `NQ${String(run).padStart(4, "0")}${String(i).padStart(30, "0")}`;
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

async function arrive(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await tick();
    for (const onload of decoding.splice(0)) onload();
  }
  await tick();
}

function watchDispose(tex: THREE.Texture): { count: number } {
  const seen = { count: 0 };
  tex.addEventListener("dispose", () => seen.count++);
  return seen;
}

/** New faces nobody shows any more: they push out everything that may be pushed out. */
async function churn(from: number, n = 40): Promise<void> {
  for (let i = from; i < from + n; i++) {
    const mat = new THREE.SpriteMaterial();
    void loadIdenticonTexture(addr(i), mat);
    mat.dispose();
  }
  await arrive();
}

beforeEach(() => {
  run++;
  decoding = [];
  drawn = 0;
  vi.stubGlobal(
    "Image",
    class {
      onload: (() => void) | null = null;
      set src(_: string) {
        drawn++;
        decoding.push(() => this.onload?.());
      }
    }
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () =>
      new Proxy(
        {},
        {
          get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => undefined),
          set: () => true,
        }
      ) as never
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("identicon texture cache", () => {
  it("keeps a held face until its last material goes, then as one of 32 spares", async () => {
    const a = new THREE.SpriteMaterial();
    const b = new THREE.SpriteMaterial();
    void loadIdenticonTexture(addr(0), a);
    void loadIdenticonTexture(addr(0), b);
    await arrive();
    const tex = peekIdenticonTexture(addr(0))!;
    const freed = watchDispose(tex);

    a.dispose();
    a.dispose(); // twice must not take away the hold of b
    await churn(100);
    expect(freed.count).toBe(0);
    expect(peekIdenticonTexture(addr(0))).toBe(tex);

    b.dispose();
    await churn(200, 31);
    expect(freed.count).toBe(0);
    await churn(300, 1);
    expect(freed.count).toBe(1);
    expect(peekIdenticonTexture(addr(0))).toBeUndefined();
    const kept = Array.from({ length: 400 }, (_, i) => peekIdenticonTexture(addr(i)));
    expect(kept.filter(Boolean)).toHaveLength(32);
  });

  it("does not let a load that finishes after release escape the limit", async () => {
    const mat = new THREE.SpriteMaterial();
    const loading = loadIdenticonTexture(addr(0), mat);
    await tick();
    mat.dispose();
    await arrive();
    const freed = watchDispose(await loading);
    await churn(100);
    expect(freed.count).toBe(1);
    expect(peekIdenticonTexture(addr(0))).toBeUndefined();
  });

  it("shares one load between a user who left and one who came back", async () => {
    const gone = new THREE.SpriteMaterial();
    const back = new THREE.SpriteMaterial();
    void loadIdenticonTexture(addr(0), gone);
    gone.dispose();
    const loading = loadIdenticonTexture(addr(0), back);
    await arrive();
    expect(drawn).toBe(1);
    const freed = watchDispose(await loading);
    await churn(100);
    expect(freed.count).toBe(0);
    back.dispose();
  });

  it("draws a freed face again when it is needed", async () => {
    void loadIdenticonTexture(addr(0));
    await arrive();
    const old = peekIdenticonTexture(addr(0));
    await churn(100);
    const mat = new THREE.SpriteMaterial();
    const loading = loadIdenticonTexture(addr(0), mat);
    await arrive();
    const fresh = await loading;
    expect(fresh === old).toBe(false);
    expect(peekIdenticonTexture(addr(0)) === fresh).toBe(true);
    mat.dispose();
  });
});

describe("identicon textures in the room", () => {
  type Room = Pick<Game, "syncState" | "applyCanvasClaim" | "clearAllCanvasClaims"> & {
    scene: THREE.Scene;
    others: Map<string, THREE.Group>;
    canvasIdenticonMeshes: Map<string, THREE.Mesh>;
  };
  const mount = (): Room => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    return new Game(host) as unknown as Room;
  };
  const player = (i: number): PlayerState =>
    ({ address: addr(i), displayName: `P${i}`, x: 0, y: 0, z: 0, vx: 0, vz: 0 }) as PlayerState;
  const face = (game: Room, i: number): THREE.Texture | null =>
    (game.others.get(addr(i))!.userData.identiconMesh as THREE.Sprite).material.map;

  it("draws nobody twice when a full room empties and fills again", async () => {
    const game = mount();
    await arrive();
    drawn = 0; // the scene loads a few pictures of its own
    const hundred = Array.from({ length: 100 }, (_, i) => player(i));
    game.syncState(hundred);
    await arrive();
    const before = hundred.map((_, i) => face(game, i));
    expect(before.every(Boolean)).toBe(true);
    expect(drawn).toBe(100);

    game.syncState([]);
    game.syncState(hundred);
    // At once, without waiting: nobody shows the placeholder.
    expect(before.every((tex, i) => face(game, i) === tex)).toBe(true);
    expect(drawn).toBe(100);

    // Nobody in the room loses their face while strangers come and go.
    const freed = before.map((tex) => watchDispose(tex!));
    for (let n = 200; n < 500; n += 20) {
      game.syncState([...hundred, ...Array.from({ length: 20 }, (_, k) => player(n + k))]);
      await arrive();
    }
    expect(freed.every((f) => f.count === 0)).toBe(true);
    game.syncState([]);
  });

  it("drops canvas faces that arrive after the tile or the room is gone", async () => {
    const game = mount();
    const flat = (): number =>
      game.scene.children.filter(
        (o: THREE.Object3D) => o instanceof THREE.Mesh && o.position.y === 0.02 && o.material.map
      ).length;
    game.applyCanvasClaim(1, 1, addr(0));
    game.applyCanvasClaim(1, 1, addr(0));
    game.applyCanvasClaim(2, 2, addr(1));
    game.applyCanvasClaim(2, 2, "");
    await arrive();
    expect([...game.canvasIdenticonMeshes.keys()]).toEqual(["1,1"]);
    expect(flat()).toBe(1);

    game.applyCanvasClaim(3, 3, addr(2));
    game.clearAllCanvasClaims();
    await arrive();
    expect(flat()).toBe(0);
  });
});
