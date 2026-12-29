import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askUsernameStatusAhead, usernameStatusAhead } from "./usernamePromptGate.js";

const NAMED = { needsPrompt: false };

describe("the username question, asked as the account is picked", () => {
  let answers: boolean;
  beforeEach(() => {
    answers = true;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: answers, json: async () => NAMED })));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("answers Enter once, for the account that was picked last", async () => {
    askUsernameStatusAhead("a");
    expect(await usernameStatusAhead("a")).toEqual(NAMED);
    expect(await usernameStatusAhead("a")).toBeUndefined();

    askUsernameStatusAhead("a");
    askUsernameStatusAhead("b");
    expect(await usernameStatusAhead("a")).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("is asked again when the server did not answer, or the device is offline by now", async () => {
    answers = false;
    askUsernameStatusAhead("a");
    expect(await usernameStatusAhead("a")).toBeUndefined();

    answers = true;
    askUsernameStatusAhead("a");
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(await usernameStatusAhead("a")).toBeUndefined();
  });

  it("is asked again after a minute", async () => {
    askUsernameStatusAhead("a");
    vi.useFakeTimers({ now: Date.now() + 61_000 });
    expect(await usernameStatusAhead("a")).toBeUndefined();
  });
});
