import { beforeEach, describe, expect, it, vi } from "vitest";
import { consumeGameReturnResume, markGameReturnResume } from "./gameReturnResume.js";

describe("coming back to the game", () => {
  beforeEach(() => sessionStorage.clear());

  it("works once, as the same account", () => {
    expect(consumeGameReturnResume()).toBeNull();
    markGameReturnResume();
    expect(consumeGameReturnResume()).toEqual({});
    markGameReturnResume("NQ07 A");
    expect(consumeGameReturnResume()).toEqual({ address: "NQ07 A" });
    expect(consumeGameReturnResume()).toBeNull();
  });

  it("is over after ten minutes", () => {
    markGameReturnResume("NQ07 A");
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 10 * 60_000 + 1_000);
    expect(consumeGameReturnResume()).toBeNull();
    vi.restoreAllMocks();
  });
});
