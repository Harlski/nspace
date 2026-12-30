import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../appVersion.js", () => ({ APP_DISPLAY_VERSION: "0" }));
vi.mock("./serverStatusDot.js", () => ({ mountServerStatusDot: () => () => {} }));
vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));

import { rememberAccountName } from "../auth/accountNames.js";
import { mountMainMenu } from "./mainMenu.js";

const WALLET = "NQ07 0000 0000 0000 0000 0000 0000 0000 0000";
const HOUR = 3_600_000;

function tokenUntil(ms: number): string {
  return `h.${btoa(JSON.stringify({ exp: Math.floor(ms / 1000) }))}.s`;
}

describe("a login that runs out while the login card is open", () => {
  const onReconnect = vi.fn();
  let unmount: () => void;
  const enter = (): HTMLButtonElement => document.querySelector("#main-menu-actions-enter")!;
  const pick = (): void =>
    document.querySelector<HTMLButtonElement>(".front__account")!.click();

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    document.body.innerHTML = `<div id="app"></div>`;
    const expiresAtMs = Date.now() + HOUR;
    unmount = mountMainMenu({
      app: document.getElementById("app")!,
      cachedSessions: [
        { address: WALLET, token: tokenUntil(expiresAtMs), updatedAt: 1, expiresAtMs, isExpired: false },
      ],
      devBypass: false,
      onPicked: () => {},
      onReconnect,
      onLoggedIn: () => {},
      onLogout: () => {},
    });
  });
  afterEach(() => {
    unmount();
    vi.useRealTimers();
  });

  it("goes in while the login is good", () => {
    pick();
    expect(enter().textContent).toBe("Play");
    enter().click();
    expect(onReconnect).toHaveBeenCalledWith(WALLET);
  });

  it("offers the new login when Enter comes too late", () => {
    pick();
    vi.advanceTimersByTime(HOUR + 1000);
    enter().click();
    expect(onReconnect).not.toHaveBeenCalled();
    expect(enter().textContent).toBe("Sign in again");
    expect(enter().disabled).toBe(false);
    expect(document.querySelector(".main-menu__terms-privacy--needs-ack")).not.toBeNull();
  });

  it("shows it as run out when it is picked too late", () => {
    vi.advanceTimersByTime(HOUR + 1000);
    pick();
    expect(enter().textContent).toBe("Sign in again");
  });
});

describe("where to begin", () => {
  it("can be chosen once it is known that the Arcade is open, and shows what they chose before", () => {
    document.body.innerHTML = `<div id="app"></div>`;
    let offer: ((from: "hub" | "arcade") => void) | null = null;
    const onStart = vi.fn();
    const unmount = mountMainMenu({
      app: document.getElementById("app")!, devBypass: false, onStart, canOfferStart: (show) => (offer = show),
      cachedSessions: [{ address: WALLET, token: tokenUntil(Date.now() + HOUR), updatedAt: 1, expiresAtMs: Date.now() + HOUR, isExpired: false }],
      onPicked: () => {}, onReconnect: () => {}, onLoggedIn: () => {}, onLogout: () => {},
    });
    const row = document.querySelector<HTMLElement>("#main-menu-start")!;
    const chosen = (): string | null | undefined => row.querySelector('[aria-checked="true"]')?.textContent;
    expect(row.hidden).toBe(true);
    offer!("arcade");
    expect([row.hidden, chosen(), onStart.mock.calls.length]).toEqual([false, "Arcade", 0]);
    row.querySelector<HTMLButtonElement>('[data-place="hub"]')!.click();
    row.querySelector<HTMLButtonElement>('[data-place="hub"]')!.click();
    expect([chosen(), onStart.mock.calls]).toEqual(["Hub", [["hub"]]]);
    row.querySelector<HTMLButtonElement>('[data-place="hub"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect([chosen(), onStart.mock.lastCall]).toEqual(["Arcade", ["arcade"]]);
    unmount();
  });
});

describe("somebody with several accounts", () => {
  const OTHER = "NQ07 0000 0000 0000 0000 0000 0000 0000 0001";
  it("is greeted as the one they used last, and enters as the one they pick", () => {
    localStorage.clear();
    rememberAccountName(WALLET, "Swift Fox");
    document.body.innerHTML = `<div id="app"></div>`;
    const expiresAtMs = Date.now() + HOUR;
    const onReconnect = vi.fn();
    const unmount = mountMainMenu({
      app: document.getElementById("app")!,
      cachedSessions: [WALLET, OTHER].map((address, i) => ({ address, token: tokenUntil(expiresAtMs), updatedAt: 9 - i, expiresAtMs, isExpired: false })),
      devBypass: false,
      onPicked: () => {},
      onReconnect,
      onLoggedIn: () => {},
      onLogout: () => {},
    });
    expect(document.querySelector(".front")!.textContent).toContain("Swift Fox");
    const faces = [...document.querySelectorAll<HTMLButtonElement>(".front__account")];
    faces.at(-1)!.click();
    document.querySelector<HTMLButtonElement>("#main-menu-actions-enter")!.click();
    expect(onReconnect).toHaveBeenCalledWith(OTHER);
    unmount();
  });
});
