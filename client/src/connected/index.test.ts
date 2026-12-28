import { afterEach, expect, it, vi } from "vitest";
import type { Game } from "../game/Game.js";
import { closeWindows, topWindow } from "../ui/oneWindow.js";
import { createOverlayBackStack } from "../ui/overlayBackStack.js";
import { mountConnectedWorld } from "./index.js";

vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));

const me = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
const other = "NQ07 0000 0000 0000 0000 0000 0000 0000 0002";

function session() {
  const parent = document.createElement("div");
  document.body.append(parent);
  const back = createOverlayBackStack();
  const uninstall = back.install();
  const pending = vi.fn(() => false);
  const self = vi.fn(() => me);
  const send = vi.fn((_msg: object) => true);
  const toast = vi.fn();
  const game = {
    isRoomChangePending: pending, getRoomId: () => "chamber", getBuildMode: () => false,
    requestRenderFor: vi.fn(), setRunWalls: vi.fn(), addFrameHook: () => vi.fn(),
  } as unknown as Game;
  const world = mountConnectedWorld({
    parent, self, send, game, toast, token: () => "", join: vi.fn(), follow: vi.fn(),
  }, back);
  world.receive({ type: "connectedFeatures", friends: true, homes: true, courses: true });
  return { parent, back, pending, self, send, toast, world, uninstall };
}
afterEach(() => {
  closeWindows();
  document.body.replaceChildren();
});

it("replaces windows, preserves the previous history entry on Back and cleans up on logout", () => {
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
    expect(back.isOpen("friends")).toBe(false);
    expect(topWindow()).toBe("homes");
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(topWindow()).toBeNull();
    expect(back.isOpen("homes")).toBe(false);
    expect(back.isOpen("underneath")).toBe(true);
    world.open("courses");
    expect(topWindow()).toBe("courses");
    const escape = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    expect(world.handleKey(escape)).toBe(true);
    expect(escape.defaultPrevented).toBe(true);
    expect(world.handleKey(escape)).toBe(false);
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

it("shows nothing until the server opens it, and puts it away when the switch goes off", () => {
  const { parent, world, send, uninstall } = session();
  const only = (on: object) => world.receive({ type: "connectedFeatures", friends: false, homes: false, courses: false, ...on });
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
    for (const id of ["friends", "homes", "courses"] as const) world.open(id, other);
    expect(topWindow()).toBeNull();
    expect(send).not.toHaveBeenCalled();
  } finally {
    world.dispose();
    uninstall();
  }
});
