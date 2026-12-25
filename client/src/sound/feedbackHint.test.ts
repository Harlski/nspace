import { beforeEach, expect, it, vi } from "vitest";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.resetModules();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
});
const load = async (token: string) => {
  const api = await import("./feedbackApi.js");
  api.setSoundFeedbackHost({ token: () => token, preview: () => null });
  return api;
};

it("shows the dot until the feedback was opened once, also after a reload", async () => {
  const api = await load("t");
  const changed = vi.fn();
  api.onFeedbackHint(changed);
  expect(api.showFeedbackHint()).toBe(true);
  api.feedbackFound();
  expect(api.showFeedbackHint()).toBe(false);
  expect(changed).toHaveBeenCalledOnce();
  vi.resetModules();
  expect((await load("t")).showFeedbackHint()).toBe(false);
});

it("leaves guests alone, and does not count them as having found it", async () => {
  const api = await load("");
  expect(api.showFeedbackHint()).toBe(false);
  api.feedbackFound();
  expect(store.size).toBe(0);
});
