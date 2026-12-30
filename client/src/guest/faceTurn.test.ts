import { expect, it } from "vitest";
import { FaceTurn } from "./faceTurn.js";

it("changes the face while its back is in front, however long the account takes", () => {
  for (const ready of [90, 700, 1234, 2600, 9001]) {
    const turn = new FaceTurn(5000);
    const change = turn.nextBack(5000 + ready);
    expect(change).toBeGreaterThanOrEqual(5000 + ready - 1);
    expect(change - ready).toBeLessThan(5000 + 1500);
    turn.handOver(change + 5);
    // The old game has the time to go.
    for (const ms of [20, 150, 300]) expect(turn.at(change + ms).wide).toBeLessThan(0);
    expect(turn.at(turn.shownAt - 1).land).toBe(0);
    for (let ms = 0; ms < 3000; ms += 50) expect(turn.at(turn.shownAt + ms).wide).toBeGreaterThan(0.6);
    const end = turn.at(turn.shownAt + 3000);
    expect([end.lift, end.land]).toEqual([0, 1]);
    expect(end.wide).toBeCloseTo(1, 3);
  }
});

it("starts from the face as it was, without a jump", () => {
  const { wide, lift, rise } = new FaceTurn(0).at(0);
  expect([wide, lift, rise]).toEqual([1, 0, 0]);
});
