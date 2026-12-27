import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { RpsShowdown, rpsTimeline, rpsWinner, type RpsCue } from "./showdown.js";
import { RPS_MODELS, type RpsChoice } from "./voxelModels.js";

const ALL: (RpsChoice | null)[] = ["rock", "paper", "scissors", null];
const PAIRS = ALL.flatMap((a) => ALL.map((b) => [a, b] as const));

function setup(opts: { apart?: number; reducedMotion?: boolean; hide?: 0 | 1 } = {}) {
  const scene = new THREE.Scene();
  const cues: RpsCue[] = [];
  const show = new RpsShowdown({
    parent: scene,
    anchor: (side, out) => {
      out.set(side * (opts.apart ?? 2), 1.6, 0);
      return side !== opts.hide;
    },
    cameraYaw: () => Math.PI / 4,
    onCue: (c) => cues.push(c),
    reducedMotion: opts.reducedMotion,
  });
  const root = scene.children[0]!;
  return { scene, show, root, cues };
}

/** Every number that decides what is on screen. */
function picture(root: THREE.Object3D): number[] {
  return root.children.flatMap((c) => {
    const m = c as THREE.InstancedMesh;
    m.updateMatrix();
    return m.visible ? [m.count, ...m.matrix.elements, ...m.instanceMatrix.array, ...(m.instanceColor?.array ?? [])] : [];
  });
}

describe("rps showdown", () => {
  it("knows who beats whom, and that any choice beats none", () => {
    expect(rpsWinner("rock", "scissors")).toBe(0);
    expect(rpsWinner("rock", "paper")).toBe(1);
    expect(rpsWinner("scissors", "paper")).toBe(0);
    expect(rpsWinner("paper", "paper")).toBeNull();
    expect(rpsWinner(null, "rock")).toBe(1);
    expect(rpsWinner(null, null)).toBeNull();
  });

  it.each([{}, { apart: 14 }, { apart: 0 }, { reducedMotion: true }, { hide: 1 as const }])(
    "plays every result to the end with sane numbers (%o)",
    (opts) => {
      for (const [a, b] of PAIRS) {
        const { show, root } = setup(opts);
        show.lock(0, 0);
        show.reveal(a, b, 1000);
        const { end } = rpsTimeline(a, b, opts.reducedMotion);
        for (let t = 0; t < end; t += 47) {
          expect(show.update(1000 + t)).toBe(true);
          expect(picture(root).every(Number.isFinite)).toBe(true);
        }
        expect(show.update(1000 + end)).toBe(false);
        expect(picture(root)).toEqual([]);
        show.dispose();
      }
    }
  );

  it("shows nothing that depends on the choice until the boxes open", () => {
    const upTo = (a: RpsChoice | null, b: RpsChoice | null) => {
      const { show, root } = setup();
      show.lock(0, 100);
      show.lock(1, 200);
      show.reveal(a, b, 1000);
      return [0, 150, 450, 899].map((t) => (show.update(1000 + t), picture(root)));
    };
    const base = upTo("rock", "rock");
    for (const [a, b] of PAIRS) expect(upTo(a, b)).toEqual(base);
  });

  it("looks the same for a viewer who arrives in the middle", () => {
    for (const at of [1200, 2600, 3000, 3400, 4100]) {
      const whole = setup();
      whole.show.reveal("scissors", "paper", 0);
      for (let t = 0; t <= at; t += 50) whole.show.update(t);
      whole.show.update(at);
      const late = setup();
      late.show.reveal("scissors", "paper", 0);
      late.show.update(at);
      expect(picture(late.root)).toEqual(picture(whole.root));
      expect(late.cues.length).toBeLessThan(whole.cues.length);
    }
  });

  it("gives each sound moment once", () => {
    const { show, cues } = setup();
    show.reveal("rock", "scissors", 0);
    for (let t = 0; t < 5000; t += 16) show.update(t);
    expect(cues).toEqual(["shake", "shake", "shake", "open", "smash", "win"]);
  });

  it("removes everything from the scene, and stays small", () => {
    const { show, scene, root } = setup();
    for (let round = 0; round < 5; round++) {
      show.reveal("rock", "paper", 0);
      show.nextRound();
    }
    expect(root.children).toHaveLength(3);
    show.dispose();
    expect(scene.children).toHaveLength(0);
    for (const model of Object.values(RPS_MODELS)) expect(model.length).toBeLessThan(400);
  });
});
