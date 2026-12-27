import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FINISHES as SERVER_FINISHES } from "../../../server/src/communityGames/kinds/types.js";
import { FINISH_MS, GameFinish } from "./finish.js";
import { FINISHES, type Finish } from "./types.js";

function setup(finish: Finish, winner: 0 | 1, opts: { apart?: number; reducedMotion?: boolean; hide?: 0 | 1 } = {}) {
  const parent = new THREE.Scene();
  const view = new GameFinish(
    {
      parent,
      anchor: (side, out) => {
        out.set(side * (opts.apart ?? 2), 1.6, 0);
        return side !== opts.hide;
      },
      cameraYaw: () => Math.PI / 4,
      colors: [0xf6ae2d, 0x38b6ff],
      reducedMotion: opts.reducedMotion,
    },
    finish,
    winner,
    0
  );
  return { parent, view };
}

/** Every number that decides what is on screen. */
function picture(parent: THREE.Object3D): number[] {
  const out: number[] = [];
  parent.updateMatrixWorld();
  parent.traverseVisible((o) => {
    if (o instanceof THREE.InstancedMesh) out.push(...o.matrixWorld.elements, ...o.instanceMatrix.array);
  });
  return out;
}

it("knows every ending the server can pick", () => {
  expect(FINISHES).toEqual(SERVER_FINISHES);
});

it("puts the halves next to each other when both stand on one square, the first player left", () => {
  const right = new THREE.Vector3(Math.cos(Math.PI / 4), 0, -Math.sin(Math.PI / 4));
  for (const winner of [0, 1] as const) {
    const { parent, view } = setup("crown", winner, { apart: 0 });
    view.update(2600);
    const [won, lost] = parent.children[0]!.children;
    const gap = lost!.position.clone().sub(won!.position).dot(right);
    expect(Math.abs(gap)).toBeGreaterThan(1);
    expect(gap > 0).toBe(winner === 0);
  }
  // Far enough apart, each half is right over its player.
  const { parent, view } = setup("crown", 0, { apart: 2 });
  view.update(2600);
  expect(parent.children[0]!.children.map((g) => g.position.x)).toEqual([0, 2]);
});

describe.each([...FINISHES])("%s", (finish) => {
  it.each([{}, { apart: 14 }, { apart: 0 }, { reducedMotion: true }, { hide: 0 as const }, { hide: 1 as const }])(
    "plays to the end with sane numbers and leaves nothing behind (%o)",
    (opts) => {
      for (const winner of [0, 1] as const) {
        const { parent, view } = setup(finish, winner, opts);
        for (let t = 0; t < FINISH_MS; t += 90) {
          expect(view.update(t)).toBe(true);
          expect(picture(parent).every(Number.isFinite)).toBe(true);
        }
        expect(view.update(FINISH_MS)).toBe(false);
        expect(picture(parent)).toEqual([]);
        view.dispose();
        expect(parent.children).toEqual([]);
      }
    }
  );

  it("shows something for both players, and the same to somebody who arrives late", () => {
    const { parent, view } = setup(finish, 0);
    view.update(2600);
    for (const side of parent.children[0]!.children) expect(picture(side).length).toBeGreaterThan(0);
    const late = setup(finish, 0);
    late.view.update(500);
    late.view.update(2600);
    expect(picture(late.parent)).toEqual(picture(parent));
  });

  it("stands still without motion", () => {
    const { parent, view } = setup(finish, 0, { reducedMotion: true });
    view.update(200);
    const first = picture(parent);
    view.update(3000);
    expect(picture(parent)).toEqual(first);
  });
});
