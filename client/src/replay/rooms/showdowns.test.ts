import * as THREE from "three";
import { beforeEach, expect, it, vi } from "vitest";
import { FINISH_MS } from "../../communityGames/finish.js";
import type { Game } from "../../game/Game.js";
import type { Line } from "./part.js";
import { ShowdownsPart } from "./showdowns.js";

beforeEach(() => void vi.stubGlobal("matchMedia", () => ({ matches: false })));

function room() {
  const scene = new THREE.Scene();
  const hooks = new Set<() => boolean>();
  const game = {
    overlayView: () => ({ scene, camera: new THREE.PerspectiveCamera() }),
    getAvatarWorldPosition: (a: string) => ({ x: a === "a" ? 0 : 2, y: 0, z: 0 }),
    avatarIdenticonDiameter: () => 1,
    addFrameHook: (fn: () => boolean) => (hooks.add(fn), () => void hooks.delete(fn)),
  } as unknown as Game;
  const part = new ShowdownsPart(game);
  return {
    part,
    tell: (at: number, show: unknown, gameId = "g") => part.take({ type: "addonShow", gameId, players: ["a", "b"], show } as unknown as Line, at),
    /** Names of what is over the heads at a time of the recording. */
    at: (t: number): string[] => {
      part.draw(t);
      for (const fn of hooks) fn();
      return scene.children.filter((c) => c.visible).map((c) => c.name);
    },
  };
}
const won = (over = {}) => ({ stage: "finish", finish: "crown", winner: 0, msAgo: 0, ...over });

it("shows who won for as long as the game did", () => {
  const { tell, at } = room();
  tell(10_000, won());
  expect(at(10_500)).toEqual(["gameFinish"]);
  expect(at(10_000 + FINISH_MS - 1)).toEqual(["gameFinish"]);
  expect(at(10_000 + FINISH_MS)).toEqual([]);
});

it("leaves out an ending that was over, and one it does not know", () => {
  const { tell, at } = room();
  tell(10_000, won());
  tell(10_000, won({ finish: "fireflies" }), "h");
  expect(at(30_000)).toEqual([]);
});

it("counts from when the game ended, for a recording that starts later", () => {
  const { tell, at } = room();
  tell(10_000, won({ msAgo: 4000 }));
  expect(at(10_100)).toEqual(["gameFinish"]);
  expect(at(11_100)).toEqual([]);
});

it("goes from a round to an ending, to a rematch, and back to the start", () => {
  const { part, tell, at } = room();
  tell(1000, { stage: "choose", locked: [true, false] });
  expect(at(1100)).toEqual(["rpsShowdown"]);
  tell(2000, won());
  expect(at(2100)).toEqual(["gameFinish"]);
  tell(3000, { stage: "choose", locked: [false, false] });
  expect(at(3100)).toEqual(["rpsShowdown"]);
  tell(4000, won({ winner: 1 }));
  tell(4500, null);
  expect(at(4600)).toEqual([]);
  tell(5000, won());
  expect(at(5100)).toEqual(["gameFinish"]);
  part.clear();
  expect(at(0)).toEqual([]);
});
