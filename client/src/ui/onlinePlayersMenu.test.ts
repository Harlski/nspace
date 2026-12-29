import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OnlinePlayerWire } from "../net/ws.js";
import { createOnlinePlayersMenu, type OnlinePlayersMenu } from "./onlinePlayersMenu.js";

const player = (n: number, more: Partial<OnlinePlayerWire> = {}): OnlinePlayerWire =>
  ({ address: `P${n}`, displayName: `Player ${n}`, roomName: "Hub", canJoin: true, ...more }) as OnlinePlayerWire;

beforeEach(() => setSharedTranslator(createTranslator("en")));
afterEach(() => document.body.replaceChildren());

function mount() {
  const calls = { goToPlayer: vi.fn(), openMembership: vi.fn(), requestPlayers: vi.fn() };
  const menu = createOnlinePlayersMenu(document.body, { ...calls, loadIdenticon: () => {} });
  const go = (address: string): void => document.querySelector<HTMLElement>(`[data-key=${address}] .online-menu__go`)!.click();
  return { menu, go, ...calls };
}

it("lists everybody, and goes to a player's room", () => {
  const { menu, go, goToPlayer, requestPlayers } = mount();
  menu.open();
  expect(requestPlayers).toHaveBeenCalledOnce();
  menu.setPlayers([player(1), player(2, { canJoin: false, self: true })]);
  expect(document.querySelectorAll(".online-menu__row")).toHaveLength(2);
  go("P1");
  expect(goToPlayer).toHaveBeenCalledWith("P1");
  expect(menu.isOpen()).toBe(false);
});

it("offers the membership once the trips of today are used up", () => {
  const { menu, go, goToPlayer, openMembership } = mount();
  menu.open();
  menu.setPlayers([player(1)], 0);
  go("P1");
  expect(goToPlayer).not.toHaveBeenCalled();
  expect(openMembership).toHaveBeenCalledWith(true);
});

describe("with what was known last", () => {
  let parent: HTMLElement;
  let menu: OnlinePlayersMenu;
  const requestPlayers = vi.fn();
  const player = (address: string): OnlinePlayerWire =>
    ({ address, displayName: address, roomName: "Hub", canJoin: true }) as OnlinePlayerWire;
  const go = () => parent.querySelector<HTMLButtonElement>(".online-menu__go");
  const text = () => parent.textContent!;

  beforeEach(() => {
    vi.useFakeTimers();
    requestPlayers.mockClear();
    parent = document.createElement("div");
    document.body.append(parent);
    menu = createOnlinePlayersMenu(parent, {
      requestPlayers,
      goToPlayer: vi.fn(),
      openMembership: vi.fn(),
      loadIdenticon: vi.fn(),
      onlineCount: () => 1,
    });
  });
  afterEach(() => {
    menu.close();
    parent.remove();
    vi.useRealTimers();
  });

  it("shows the last list at once; numbers and Go wait for the new one", () => {
    menu.open();
    menu.setPlayers([player("ann")], 3);
    expect(text()).toContain("· 1");
    menu.close();
    vi.advanceTimersByTime(10_000);
    menu.open();
    const row = parent.querySelector("li");
    expect(text()).toContain("ann");
    expect(text()).not.toMatch(/· 1|3/);
    expect(go()!.disabled).toBe(true);
    menu.setPlayers([player("ann")], 2);
    expect(go()!.disabled).toBe(false);
    expect(text()).toContain("2");
    expect(parent.querySelector("li")).toBe(row);
  });

  it("does not show a list older than half a minute", () => {
    menu.open();
    menu.setPlayers([player("ann")]);
    menu.close();
    vi.advanceTimersByTime(31_000);
    menu.open();
    expect(text()).not.toContain("ann");
  });

  it("asks once when the pointer came near just before", () => {
    menu.soon();
    menu.open();
    expect(requestPlayers).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(5_000);
    expect(requestPlayers).toHaveBeenCalledTimes(2);
  });
});
