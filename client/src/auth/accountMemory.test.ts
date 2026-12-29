import { beforeEach, describe, expect, it, vi } from "vitest";
import { createAccountMemory, forgetAccountMemory } from "./accountMemory.js";
import { clearCachedSession, removeCachedSession, saveCachedSession } from "./session.js";

/** A server that answers when told to. */
function server() {
  const open: Array<(value: string) => void> = [];
  const ask = vi.fn((_token: string) => new Promise<string>((answer) => open.push(answer)));
  return { ask, answer: (value: string) => open.shift()!(value) };
}

describe("account memory", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the last answer to show, and asks again once it is not young enough", async () => {
    vi.useFakeTimers();
    const ask = vi.fn(async (token: string) => `${token} ${ask.mock.calls.length}`);
    const memory = createAccountMemory(ask);
    expect(memory.known("a")).toBeNull();
    expect(await memory.get("a", 5_000)).toBe("a 1");
    expect(await memory.get("a", 5_000)).toBe("a 1");
    vi.advanceTimersByTime(6_000);
    expect(memory.known("a")?.data).toBe("a 1");
    expect(memory.isFresh("a", 5_000)).toBe(false);
    expect(await memory.get("a", 5_000)).toBe("a 2");
    vi.useRealTimers();
  });

  it("shares one request, and keeps the last answer when the next one fails", async () => {
    const { ask, answer } = server();
    const memory = createAccountMemory(ask);
    const both = Promise.all([memory.get("a", 0), memory.get("a", 0)]);
    answer("first");
    expect(await both).toEqual(["first", "first"]);
    expect(ask).toHaveBeenCalledTimes(1);
    ask.mockRejectedValueOnce(new Error("offline"));
    await expect(memory.get("a", 0)).rejects.toThrow("offline");
    expect(memory.known("a")?.data).toBe("first");
    const again = memory.get("a", 0);
    answer("second");
    expect(await again).toBe("second");
  });

  it("never shows one account what another one got", async () => {
    const memory = createAccountMemory(async (token) => `of ${token}`);
    await memory.get("a", 0);
    expect(memory.known("b")).toBeNull();
    expect(memory.isFresh("b", 60_000)).toBe(false);
    expect(await memory.get("b", 60_000)).toBe("of b");
    expect(memory.known("a")).toBeNull();
  });

  it.each([
    ["signing in", () => saveCachedSession("token-b", "NQ02")],
    ["removing a saved account", () => removeCachedSession("NQ01")],
    ["signing out", () => clearCachedSession()],
    ["leaving the game", () => forgetAccountMemory()],
  ])("is empty after %s, also when an answer arrives later", async (_what, leave) => {
    const { ask, answer } = server();
    const memory = createAccountMemory(ask);
    const first = memory.get("a", 0);
    answer("known");
    await first;
    const late = memory.get("a", 0);
    leave();
    expect(memory.known("a")).toBeNull();
    answer("late");
    await late;
    expect(memory.known("a")).toBeNull();
  });

  it("asks once more when something changed while the answer was on its way", async () => {
    const { ask, answer } = server();
    const memory = createAccountMemory(ask);
    const asked = memory.get("a", 5_000);
    memory.changed();
    answer("before the change");
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
    answer("after the change");
    expect(await asked).toBe("after the change");
    memory.changed((value) => `${value}, and more`);
    expect(memory.known("a")?.data).toBe("after the change, and more");
    expect(memory.isFresh("a", 5_000)).toBe(false);
  });
});
