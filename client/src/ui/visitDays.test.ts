import { beforeEach, describe, expect, it } from "vitest";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { visitDaysText } from "./visitDays.js";

beforeEach(() => setSharedTranslator(createTranslator("en")));

describe("visitDaysText", () => {
  it("puts the days that only grow first, and the streak beside them", () => {
    expect(visitDaysText({ daysHere: 43, streakDays: 5, bestStreakDays: 12 })).toEqual({
      days: "43 days here",
      runs: "5 days in a row · longest 12 in a row",
    });
  });

  it("does not speak of a streak that ended", () => {
    expect(visitDaysText({ daysHere: 43, streakDays: 0, bestStreakDays: 12 })!.runs).toBe("longest 12 in a row");
    expect(visitDaysText({ daysHere: 1, streakDays: 1, bestStreakDays: 1 })).toEqual({ days: "1 day here", runs: "" });
    expect(visitDaysText(undefined)).toBeNull();
  });
});
