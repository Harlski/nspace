// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../game/identiconTexture.js", () => ({ identiconDataUrl: async (a: string) => `data:face,${a}` }));

import { DIE_REST_MS, type DieWire } from "./die.js";
import { DieSigns } from "./signs.js";

let frame: () => void;
let faces: Record<string, number>;
let now = 0;
const open = vi.fn();
const roll: NonNullable<DieWire["roll"]> = { address: "NQ11", displayName: "Ann", leftMs: DIE_REST_MS + 1000, from: { x: 0, z: 0, ms: 1000 } };

function make(): DieSigns {
  const signs = new DieSigns(
    {
      addFrameHook: (fn) => ((frame = () => void fn(0, now)), () => {}),
      dieFaceAt: (x, z) => faces[`${x},${z}`] ?? null,
      dieCardAnchor: (x, z) => ({ x: x * 100, y: z * 100 }),
    },
    open
  );
  Object.defineProperties(signs.root, { clientWidth: { value: 390 }, clientHeight: { value: 800 } });
  return signs;
}

beforeEach(() => {
  now = 0;
  faces = { "3,1": 5 };
  open.mockClear();
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

it("shows who rolled what above the die until it can be rolled again", async () => {
  const signs = make();
  signs.changed([{ x: 3, z: 1, die: { face: 5, roll } }, { x: 9, z: 9 }]);
  const el = signs.root.firstElementChild as HTMLElement;
  expect(signs.root.childElementCount).toBe(1);
  expect(el.hidden).toBe(false);
  expect(el.style.transform).toBe("translate(300.0px,100.0px)");
  expect(el.style.getPropertyValue("--wait")).toBe("1000ms");
  expect(el.querySelector("b")!.textContent).toBe("5");
  await Promise.resolve();
  expect(el.querySelector("img")!.getAttribute("src")).toBe("data:face,NQ11");
  el.querySelector("button")!.click();
  expect(open).toHaveBeenCalledExactlyOnceWith("NQ11", "Ann");

  now = roll.leftMs - 1;
  frame();
  expect(signs.root.childElementCount).toBe(1);
  now = roll.leftMs;
  frame();
  expect(signs.root.childElementCount).toBe(0);
});

it("goes along with the die, and goes away with it or with the room", () => {
  const signs = make();
  signs.changed([{ x: 3, z: 1, die: { face: 5, roll } }]);
  faces = { "4,4": 5 };
  signs.changed([{ x: 4, z: 4, die: { face: 5, roll: { address: "NQ11", displayName: "Ann", leftMs: 2000 } } }]);
  expect(signs.root.childElementCount).toBe(1);
  expect((signs.root.firstElementChild as HTMLElement).style.getPropertyValue("--wait")).toBe(`${2000 - DIE_REST_MS}ms`);
  signs.enterRoom([{ x: 4, z: 4, die: { face: 5 } }]);
  expect(signs.root.childElementCount).toBe(0);
});

it("stays on the screen when the die rolls to its edge, and is not shown for one far off", () => {
  const signs = make();
  const shown = (x: number, z: number): string | null => {
    faces = { [`${x},${z}`]: 5 };
    signs.enterRoom([{ x, z, die: { face: 5, roll } }]);
    const el = signs.root.firstElementChild as HTMLElement;
    return el.hidden ? null : `${el.style.transform} ${el.style.getPropertyValue("--tail")}`;
  };
  expect(shown(4, 3)).toBe("translate(333.0px,300.0px) 29.0px");
  expect(shown(0, 0)).toBe("translate(57.0px,70.0px) -29.0px");
  expect(shown(6, 3)).toBe(null);
  // Below the bar at the top, too.
  const bar = document.createElement("div");
  bar.className = "hud-top-strip";
  bar.getBoundingClientRect = () => new DOMRect(0, 0, 390, 44);
  document.body.append(bar);
  expect(shown(2, 0)).toBe("translate(200.0px,114.0px) 0.0px");
  bar.remove();
  expect(shown(1, 10)).toBe(null);
});
