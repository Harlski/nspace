import { afterEach, expect, it, vi } from "vitest";
import { runJobsWhenIdle } from "./idleJobs.js";

afterEach(() => void vi.unstubAllGlobals());

function fakeIdle(): (() => void)[] {
  const queue: (() => void)[] = [];
  vi.stubGlobal("requestIdleCallback", (cb: () => void) => queue.push(cb));
  return queue;
}

it("nothing runs at once, then one job per idle moment, in order", () => {
  const queue = fakeIdle();
  const ran: number[] = [];
  runJobsWhenIdle(
    [1, 2, 3].map((n) => () => void ran.push(n)),
    () => true
  );
  expect(ran).toEqual([]);
  for (let n = 1; n <= 3; n++) {
    expect(queue.length).toBe(1);
    queue.shift()!();
    expect(ran.length).toBe(n);
  }
  expect(ran).toEqual([1, 2, 3]);
  expect(queue.length).toBe(0);
});

it("stops when the jobs are no longer wanted", () => {
  const queue = fakeIdle();
  const ran: number[] = [];
  let wanted = true;
  runJobsWhenIdle(
    [1, 2].map((n) => () => void ran.push(n)),
    () => wanted
  );
  queue.shift()!();
  wanted = false;
  queue.shift()!();
  expect(ran).toEqual([1]);
  expect(queue.length).toBe(0);
});

it("works without requestIdleCallback", async () => {
  const ran: number[] = [];
  await new Promise<void>((resolve) => {
    runJobsWhenIdle([() => void ran.push(1), () => (ran.push(2), resolve())], () => true);
  });
  expect(ran).toEqual([1, 2]);
});
