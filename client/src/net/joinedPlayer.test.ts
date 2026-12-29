import { describe, expect, it } from "vitest";
import { withJoinedPlayer } from "./joinedPlayer.js";
import { mergeStateDeltaPlayer } from "./mergeStateDeltaPlayer.js";

const player = (address: string, x = 0) => ({
  address,
  displayName: address,
  x,
  y: 0,
  z: 0,
  vx: 0,
  vz: 0,
  playerLevel: 1,
});

describe("withJoinedPlayer", () => {
  it("adds a new player and keeps the others", () => {
    const next = withJoinedPlayer([player("NQME"), player("NQADA")], player("NQBOB", 3));
    expect(next.map((p) => p.address)).toEqual(["NQME", "NQADA", "NQBOB"]);
  });

  it("counts a player once when their level was told before they were announced", () => {
    const early = mergeStateDeltaPlayer<ReturnType<typeof player>>(undefined, { ...player("NQBOB", 3), playerLevel: 2 });
    const next = withJoinedPlayer([player("NQME"), early], { ...player("NQBOB", 4), playerLevel: 2 });
    expect(next.map((p) => p.address)).toEqual(["NQME", "NQBOB"]);
    expect(next[1]).toMatchObject({ x: 4, playerLevel: 2 });
  });

  it("starts them standing still, on the floor when no height came along", () => {
    const next = withJoinedPlayer([], { ...player("NQBOB"), y: undefined as unknown as number, vx: 5 });
    expect(next[0]).toMatchObject({ y: 0, vx: 0, vz: 0 });
  });
});
