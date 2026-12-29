import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../appVersion.js", () => ({ APP_DISPLAY_VERSION: "0" }));
vi.mock("../ambientCast/mountAmbientCast.js", () => ({ mountAmbientCast: () => () => {} }));
vi.mock("./serverStatusDot.js", () => ({ mountServerStatusDot: () => () => {} }));
vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:," }));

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
    document.querySelector<HTMLButtonElement>(".main-menu__cached-avatar")!.click();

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
    expect(enter().textContent).toBe("Enter");
    enter().click();
    expect(onReconnect).toHaveBeenCalledWith(WALLET);
  });

  it("offers the new login when Enter comes too late", () => {
    pick();
    vi.advanceTimersByTime(HOUR + 1000);
    enter().click();
    expect(onReconnect).not.toHaveBeenCalled();
    expect(enter().textContent).toBe("Re-login");
    expect(enter().disabled).toBe(false);
    expect(document.querySelector(".main-menu__terms-privacy--needs-ack")).not.toBeNull();
  });

  it("shows it as run out when it is picked too late", () => {
    vi.advanceTimersByTime(HOUR + 1000);
    pick();
    expect(enter().textContent).toBe("Re-login");
  });
});
