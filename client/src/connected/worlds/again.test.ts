import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GAMES } from "../hallGames.js";
import type { HallGameId, HallRun } from "../hallTypes.js";
import { Show } from "./show.js";
import { Steer } from "./steer.js";
import type { WorldGame, WorldKit } from "./world.js";

vi.mock("@nspace/i18n", () => ({ t: (k: string) => k }));

const WORLDS = (Object.keys(GAMES) as HallGameId[]).filter((id) => GAMES[id].world);
const insets = () => ({ top: 0, right: 0, bottom: 0, left: 0 });
const FILES = import.meta.glob<{ default: { make(kit: WorldKit): WorldGame } }>(["./*.ts", "!./*.test.ts"]);
const fileOf = (id: HallGameId): string => id.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());
/** So far into the run, and so long is the end looked at. */
const [INTO, END] = [5000, 9000];

async function make(id: HallGameId): Promise<{ scene: THREE.Scene; game: WorldGame }> {
  const canvas = document.createElement("canvas");
  const scene = new THREE.Scene();
  const stage = {
    canvas, scene, w: 390, h: 760, still: true, tilt: { yaw: 0, pitch: 0 }, target: { x: 0, y: 0, z: 0, dist: 20 }, side: new THREE.Vector3(1, 0, 0), insets: {},
    sky: new Proxy({}, { get: () => () => {} }), aim: () => {}, fit: () => ({ x: 0, y: 0, z: 0, dist: 20 }), follow: () => {}, identicon: () => null,
    camera: new THREE.PerspectiveCamera(30), onScreen: (x: number, _y: number, z: number) => ({ x: x * 30, y: z * 30 }),
  } as never;
  const { default: world } = await FILES[`./${fileOf(id)}.ts`]!();
  const sound = new Proxy({}, { get: () => () => {} });
  const ear = new Proxy({}, { get: () => () => sound });
  return { scene, game: world.make({ game: id, stage, ear, steer: new Steer(stage, { tap: () => {}, touched: () => {} }), act: () => {}, watched: true, recorded: false, ends: () => 0 } as unknown as WorldKit) };
}

/** Everything in the world that is the same each time: no faces, and nothing that flies about. */
function looks(scene: THREE.Scene): string[] {
  const out: string[] = [];
  const see = (o: THREE.Object3D, path: string): void => {
    if (o instanceof THREE.Points || o instanceof THREE.Sprite) return;
    if (!o.visible) return void out.push(`${path} hidden`);
    const r = (v: THREE.Vector3 | THREE.Euler): string => [v.x, v.y, v.z].map((n) => n.toFixed(1).replace("-0.0", "0.0")).join(" ");
    out.push(`${path} ${o.type} at ${r(o.position)} size ${r(o.scale)}${o instanceof THREE.InstancedMesh ? ` x${o.count}` : ""}`);
    o.children.forEach((k, i) => see(k, `${path}.${i}`));
  };
  see(scene, "");
  return out;
}

describe("playing again", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    vi.spyOn(Math, "random").mockReturnValue(0.5);
  });
  afterEach(() => vi.restoreAllMocks());

  it.each(WORLDS)("%s: the world is as it was before the last end", async (id) => {
    const [fresh, used] = [await make(id), await make(id)];
    const play = async (games: WorldGame[], from: number, over: boolean): Promise<void> => {
      const show = (await Show.load(id, "ADA", insets))!;
      let last: HallRun | null = null;
      for (let now = from; now <= from + INTO; now += 50) {
        show.feed(now, (run, at) => {
          last = run;
          for (const g of games) g.take(run, at);
        });
        for (const g of games) g.frame(now);
      }
      if (!over) return;
      const from2 = from + INTO;
      for (const g of games) g.take({ ...last!, phase: "over" }, from2);
      for (let now = from2; now <= from2 + END; now += 50) for (const g of games) g.frame(now);
    };
    await play([used.game], 1000, true);
    await play([used.game, fresh.game], 1000 + INTO + END + 1000, false);
    expect(looks(used.scene)).toEqual(looks(fresh.scene));
  });
});
