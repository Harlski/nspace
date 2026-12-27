import { describe, expect, it } from "vitest";
import type { MembershipInfo } from "./api.js";
import { amountSteps, bannerDue, ENDS_SOON_MS, levelFor, NUDGE_AFTER_MS, NUDGE_AGAIN_MS, nearestStep, parseDollars } from "./rules.js";

const NOW = 2_000_000_000_000;
const info = (over: Partial<MembershipInfo> = {}): MembershipInfo =>
  ({ open: true, level: null, endsAt: null, nudge: true, ...over }) as MembershipInfo;
const never = { nudgedAt: 0, remindedFor: 0 };

describe("bannerDue", () => {
  it("waits a few minutes, then stays away for two weeks", () => {
    expect(bannerDue(info(), never, NUDGE_AFTER_MS - 1, NOW)).toBeNull();
    expect(bannerDue(info(), never, NUDGE_AFTER_MS, NOW)).toBe("nudge");
    expect(bannerDue(info(), { ...never, nudgedAt: NOW - NUDGE_AGAIN_MS + 1 }, NUDGE_AFTER_MS, NOW)).toBeNull();
    expect(bannerDue(info(), { ...never, nudgedAt: NOW - NUDGE_AGAIN_MS }, NUDGE_AFTER_MS, NOW)).toBe("nudge");
  });
  it("leaves new players alone, and everyone while membership is off", () => {
    expect(bannerDue(info({ nudge: false }), never, NUDGE_AFTER_MS, NOW)).toBeNull();
    expect(bannerDue(info({ open: false }), never, NUDGE_AFTER_MS, NOW)).toBeNull();
  });
  it("reminds a member once, shortly before the end", () => {
    const endsAt = NOW + ENDS_SOON_MS - 1;
    const member = info({ level: "member", endsAt, nudge: false });
    expect(bannerDue(member, never, 0, NOW)).toBe("ends-soon");
    expect(bannerDue(member, { ...never, remindedFor: endsAt }, 0, NOW)).toBeNull();
    expect(bannerDue({ ...member, endsAt: NOW + ENDS_SOON_MS }, never, NUDGE_AFTER_MS, NOW)).toBeNull();
  });
});

it("reads a typed amount", () => {
  const limits = { min: 100, max: 10_000 };
  expect(parseDollars("7", limits)).toBe(700);
  expect(parseDollars("$7,5", limits)).toBe(750);
  expect(parseDollars("100.00", limits)).toBe(10_000);
  for (const bad of ["", "0.99", "100.01", "abc", "1.234", "-5"]) expect(parseDollars(bad, limits)).toBeNull();
});

it("finds the level of an amount", () => {
  const levels = [
    { id: "supporter", fromCents: 100 },
    { id: "member", fromCents: 500 },
  ] as unknown as Parameters<typeof levelFor>[0];
  expect(levelFor(levels, 99)).toBeNull();
  expect(levelFor(levels, 499)?.id).toBe("supporter");
  expect(levelFor(levels, 5000)?.id).toBe("member");
});

it("puts the slider on the nearest stop", () => {
  const steps = amountSteps({ min: 100, max: 10_000 });
  expect([steps[0], steps.at(-1)]).toEqual([100, 10_000]);
  for (const c of [100, 500, 1000]) expect(steps[nearestStep(steps, c)]).toBe(c);
  expect(steps[nearestStep(steps, 730)]).toBe(700);
  expect(amountSteps({ min: 300, max: 1000 })).toEqual([300, 400, 500, 600, 700, 800, 1000]);
});
