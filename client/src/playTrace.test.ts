import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayTrace, thinOut, windowName, type PlayTraceBatch } from "./playTrace.js";

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function setup() {
  let now = 1000;
  let frame: (dt: number) => boolean = () => false;
  const room = document.body.appendChild(document.createElement("div"));
  const menu = document.body.appendChild(document.createElement("div"));
  const sent: PlayTraceBatch[] = [];
  const view = { x: 1, y: 0, z: 2, yaw: 0, left: -10, right: 10, top: 6, bottom: -6 };
  const trace = new PlayTrace({
    room,
    now: () => now,
    ping: () => {},
    send: (b) => sent.push(b),
    game: {
      sceneView: () => view,
      addFrameHook: (fn: (dt: number, nowMs: number) => boolean) => {
        frame = (dt) => fn(dt, now);
        return () => (frame = () => false);
      },
      // The screen is the floor, seen from straight above.
      pickRayAt: (x: number, y: number) => ({ ray: { origin: { x, y: 10, z: y }, direction: { x: 0, y: -1, z: 0 } } }),
    } as never,
  });
  const mouse = (type: string, x: number, y: number, on: Element = room, pointerType = "mouse"): void => {
    const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
    Object.defineProperty(e, "pointerType", { value: pointerType });
    on.dispatchEvent(e);
  };
  return { trace, sent, view, room, menu, mouse, wait: (ms: number) => ((now += ms), frame(0.016)), tick: (ms: number) => (now += ms) };
}

describe("what is collected about play", () => {
  it("is nothing until the server asks, and nothing after it stops asking", () => {
    const s = setup();
    s.mouse("pointermove", 1, 1);
    s.wait(10_000);
    expect(s.sent).toEqual([]);
    s.trace.setOn(true);
    s.mouse("pointermove", 1, 1);
    s.trace.setOn(false);
    s.wait(10_000);
    s.trace.send();
    expect(s.sent).toEqual([]);
  });

  it("is the mouse over the room, not over menus and not a finger", () => {
    const s = setup();
    s.trace.setOn(true);
    s.mouse("pointermove", 1, 2);
    s.tick(200);
    s.mouse("pointermove", 9, 9, s.menu);
    s.mouse("pointermove", 9, 9, s.room, "touch");
    s.trace.send();
    expect(s.sent[0]!.p).toEqual([200, 10, 20]);
  });

  it("keeps the last moment before a click in finer steps", () => {
    const s = setup();
    s.trace.setOn(true);
    // A curve, so no point can be left out.
    for (let i = 0; i <= 10; i++) {
      s.mouse("pointermove", i, i * i);
      s.tick(40);
    }
    s.trace.send();
    const coarse = s.sent.pop()!.p!.length / 3;
    for (let i = 0; i <= 10; i++) {
      s.mouse("pointermove", i, i * i);
      s.tick(40);
    }
    s.mouse("pointerdown", 11, 121);
    s.trace.send();
    const fine = s.sent.pop()!.p!.length / 3;
    expect(coarse).toBeLessThanOrEqual(5);
    expect(fine).toBeGreaterThanOrEqual(10);
  });

  it("is the view when it changes, sent every five seconds", () => {
    const s = setup();
    s.trace.setOn(true);
    s.wait(600);
    s.wait(600);
    s.view.x = 5;
    s.view.yaw = Math.PI / 2;
    s.wait(600);
    s.wait(5000);
    expect(s.sent).toHaveLength(1);
    const v = s.sent[0]!.v!;
    expect(v).toHaveLength(12);
    expect(v.slice(1, 6)).toEqual([10, 20, 120, 200, 0]);
    expect(v.slice(7)).toEqual([50, 20, 120, 200, 90]);
  });

  it("says the view again after a lost connection, although it is the same", () => {
    const s = setup();
    s.trace.setOn(true);
    s.wait(600);
    s.wait(5000);
    s.trace.newVisit();
    s.wait(600);
    s.wait(5000);
    expect(s.sent.map((b) => b.v?.slice(1))).toEqual([[10, 20, 120, 200, 0], [10, 20, 120, 200, 0]]);
  });
});

it("leaves out points on a straight line, but never a click", () => {
  const line = [0, 1, 2, 3, 4].map((i) => ({ t: i * 100, x: i * 10, z: 0 }));
  expect(thinOut(line).map((p) => p.x)).toEqual([0, 40]);
  expect(thinOut(line.map((p, i) => (i === 2 ? { ...p, keep: true as const } : p))).map((p) => p.x)).toEqual([0, 20, 40]);
  // Standing still in between is not a straight line in time.
  expect(thinOut([{ t: 0, x: 0, z: 0 }, { t: 100, x: 40, z: 0 }, { t: 900, x: 50, z: 0 }])).toHaveLength(3);
});

it("names windows after the code, not after what is in them", () => {
  const el = document.createElement("div");
  el.className = "rooms-modal__dialog rooms-modal__dialog--catalog";
  expect(windowName(el)).toBe("rooms-modal");
  const shell = document.createElement("div");
  shell.className = "gw sound-modal";
  shell.append(el);
  el.className = "gw__panel";
  expect(windowName(el)).toBe("sound-modal");
  el.className = "";
  expect(windowName(el)).toBeNull();
});
