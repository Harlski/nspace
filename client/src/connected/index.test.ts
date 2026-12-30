import { afterEach, expect, it, vi } from "vitest";
import type { Game } from "../game/Game.js";
import { closeWindows, topWindow } from "../ui/oneWindow.js";
import { fakeHistory } from "../ui/fakeHistory.js";
import { createOverlayBackStack } from "../ui/overlayBackStack.js";
import { useBackStack } from "../ui/window.js";
import { mountConnectedWorld } from "./index.js";

vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));

const me = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const other = "NQ07 0000 0000 0000 0000 0000 0000 0000 0002";

function session() {
  const parent = document.createElement("div");
  document.body.append(parent);
  fakeHistory();
  const back = createOverlayBackStack();
  const stopBack = back.install();
  useBackStack(back);
  const uninstall = () => {
    useBackStack(null);
    stopBack();
  };
  const pending = vi.fn(() => false);
  const self = vi.fn(() => me);
  const send = vi.fn((_msg: object) => true);
  const toast = vi.fn();
  const game = {
    isRoomChangePending: pending, getRoomId: () => "chamber", getBuildMode: () => false,
    requestRenderFor: vi.fn(), setRunWalls: vi.fn(), setWalkHeld: vi.fn(), forgetWalkGoal: vi.fn(), walkToTile: vi.fn(() => true), getWalkGoal: () => null, setDoors: vi.fn(), setStageView: vi.fn(), addFrameHook: () => vi.fn(),
  } as unknown as Game;
  const world = mountConnectedWorld({
    parent, self, send, game, toast, token: () => "", join: vi.fn(), follow: vi.fn(),
  });
  world.receive({ type: "connectedFeatures", friends: true, homes: true, atlas: true, courses: true, hall: true });
  return { parent, back, pending, self, send, toast, world, uninstall };
}
afterEach(() => {
  closeWindows();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** The frame notices a moment later that a window opened or closed. */
const settled = () => new Promise((done) => setTimeout(done, 80));

it("replaces windows, preserves the previous history entry on Back and cleans up on logout", async () => {
  const { parent, back, world, send, uninstall } = session();
  try {
    back.push("underneath", () => {});
    world.open("friends");
    expect(topWindow()).toBe("friends");
    expect(send).toHaveBeenCalledWith({ type: "friendsList" });
    world.receive({
      type: "friendsState", incoming: [], outgoing: [], invites: [], party: null,
      settings: { availability: "open", requests: true, arrivals: "off" },
      friends: [{ address: other, name: "Visitor", status: "online", place: null,
        here: false, canGo: false, favourite: false }],
    });
    parent.querySelector<HTMLButtonElement>(`[data-k="more:${other}"]`)!.click();
    parent.querySelector<HTMLButtonElement>(`[data-k="home:${other}"]`)!.click();
    expect(send).toHaveBeenCalledWith({ type: "homes", a: "card", address: other });
    await settled();
    expect(back.top()).toMatch(/^homes/);
    expect(topWindow()).toBe("homes");
    history.back();
    await settled();
    expect(topWindow()).toBeNull();
    expect(back.top()).toBe("underneath");
    world.open("courses");
    await settled();
    expect(topWindow()).toBe("courses");
    expect(world.takesKeys()).toBe(true);
    const escape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    window.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(topWindow()).toBeNull();
    expect(world.takesKeys()).toBe(false);
    world.open("friends");
  } finally {
    world.dispose();
    uninstall();
  }
  expect(topWindow()).toBeNull();
  expect(parent.childElementCount).toBe(0);
});

it("keeps guest and mid-transition sessions out of world windows", () => {
  const { world, pending, self, send, toast, uninstall } = session();
  try {
    pending.mockReturnValue(true);
    world.open("homes");
    expect(toast).toHaveBeenCalledWith("Wait until you arrive.");
    pending.mockReturnValue(false);
    self.mockReturnValue("guest:demo");
    world.open("friends");
    world.open("courses");
    expect(topWindow()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  } finally {
    world.dispose();
    uninstall();
  }
});

it("tells the server once when the world map closes, whichever way", async () => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  const { world, back, send, uninstall } = session();
  const said = () => send.mock.calls.map(([m]) => (m as { type: string }).type).filter((type) => type.startsWith("atlas"));
  try {
    back.push("underneath", () => {});
    world.open("atlas");
    await settled();
    expect(topWindow()).toBe("atlas");
    history.back();
    await settled();
    expect(topWindow()).toBeNull();
    expect(back.top()).toBe("underneath");
    world.open("atlas");
    world.receive({ type: "connectedFeatures", friends: true, homes: true, atlas: false, courses: true, hall: true });
    expect(topWindow()).toBeNull();
    world.open("atlas");
    expect(topWindow()).toBeNull();
    expect(said()).toEqual(["atlasOpen", "atlasClose", "atlasOpen", "atlasClose"]);
  } finally {
    world.dispose();
    uninstall();
  }
});

it("shows nothing until the server opens it, and puts it away when the switch goes off", () => {
  const { parent, world, send, uninstall } = session();
  const only = (on: object) => world.receive({ type: "connectedFeatures", friends: false, homes: false, atlas: false, courses: false, hall: false, ...on });
  try {
    world.open("friends");
    world.receive({ type: "friendsRequest", from: { address: other, name: "Visitor" } });
    world.receive({
      type: "friendsState", incoming: [{ address: other, name: "Visitor" }], outgoing: [], invites: [], party: null,
      settings: { availability: "open", requests: true, arrivals: "off" },
      friends: [{ address: me, name: "Pal", status: "online", place: null, here: false, canGo: false, favourite: false }],
    });
    expect(parent.querySelector(".cwf-prompt"), "the window asks it already").toBeNull();
    expect(parent.querySelector(`[data-k="yes:${other}"]`)).not.toBeNull();

    // Homes go: friends stay, without the way to a home.
    only({ friends: true });
    expect(topWindow()).toBe("friends");
    world.receive({ type: "friendsState", incoming: [], outgoing: [], invites: [], party: null,
      settings: { availability: "open", requests: true, arrivals: "off" },
      friends: [{ address: other, name: "Visitor", status: "online", place: null, here: false, canGo: false, favourite: false }] });
    parent.querySelector<HTMLButtonElement>(`[data-k="more:${other}"]`)!.click();
    expect(parent.querySelector(`[data-k="home:${other}"]`)).toBeNull();

    only({});
    expect(topWindow()).toBeNull();
    send.mockClear();
    for (const id of ["friends", "homes", "atlas", "courses", "hall"] as const) world.open(id, other);
    expect(topWindow()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  } finally {
    world.dispose();
    uninstall();
  }
});
