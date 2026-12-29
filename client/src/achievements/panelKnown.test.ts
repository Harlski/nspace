import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { forgetAccountMemory } from "../auth/accountMemory.js";
import type { AchievementProgress } from "./api.js";
import { createAchievementPanel, type AchievementPanel } from "./panel.js";

let token = "ann";
vi.mock("../auth/session.js", () => ({ loadCachedSession: () => ({ token }) }));
vi.mock("../net/apiBase.js", () => ({ apiUrl: (path: string) => path }));

const walk = {
  achievementId: "walk",
  title: "Long walk",
  description: "",
  category: "exploration",
  points: 5,
  completed: false,
  completedAt: null,
  progress: 1,
  threshold: 10,
  rewardSku: null,
  rewardDisplayName: null,
  rewardPresetId: null,
  sortOrder: 1,
} satisfies AchievementProgress;

let parent: HTMLElement;
let panel: AchievementPanel;
const onRefreshFailed = vi.fn();
const text = () => parent.textContent!;
const answer = (totalPoints: number) =>
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: true,
    json: async () => ({ totalPoints, achievements: [walk] }),
  } as Response);

beforeEach(async () => {
  forgetAccountMemory();
  token = "ann";
  vi.useFakeTimers();
  onRefreshFailed.mockClear();
  vi.stubGlobal("fetch", vi.fn());
  parent = document.createElement("div");
  document.body.append(parent);
  panel = createAchievementPanel(parent, { onRefreshFailed });
  answer(42);
  panel.open();
  await vi.waitFor(() => expect(text()).toContain("42"));
  panel.close();
  vi.advanceTimersByTime(61_000);
});
afterEach(() => {
  parent.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shows the last list at once and takes over the new one in place", async () => {
  answer(50);
  panel.open();
  expect(text()).toContain("42");
  const row = parent.querySelector("[data-key]");
  await vi.waitFor(() => expect(text()).toContain("50"));
  expect(parent.querySelector("[data-key]")).toBe(row);
});

it("keeps the list when the new one fails, and says so", async () => {
  vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
  panel.open();
  await vi.waitFor(() => expect(onRefreshFailed).toHaveBeenCalledOnce());
  expect(text()).toContain("42");
});

it("starts empty for another account", () => {
  token = "bea";
  vi.mocked(fetch).mockReturnValueOnce(new Promise(() => {}));
  panel.open();
  expect(text()).not.toContain("42");
});
