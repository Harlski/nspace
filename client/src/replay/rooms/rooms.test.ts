import { describe, expect, it } from "vitest";
import type { Game } from "../../game/Game.js";
import type { Scene } from "../scenes.js";
import { MatchPart } from "./match.js";
import { MazePart } from "./maze.js";
import type { Eye, Line, RoomPart } from "./part.js";

const names: Record<string, string> = { a: "Ada", b: "Bea" };
const eye: Eye = { subject: "a", nameOf: (x) => names[x] ?? "", wildsZone: 0 };
const scene = (roomId: string): Scene => ({ world: { roomId } }) as Scene;

/** Writes down what the game was asked to do. */
function fakeGame(): { game: Game; asked: () => unknown[][] } {
  let log: unknown[][] = [];
  const game = new Proxy({}, { get: (_t, name) => (...args: unknown[]) => void log.push([name, ...args]) }) as Game;
  return {
    game,
    asked: () => {
      const was = log;
      log = [];
      return was;
    },
  };
}

function tell(part: RoomPart, lines: [number, Line][], fresh = false): void {
  for (const [at, m] of lines) part.take(m, at, fresh, eye);
}

describe("a match", () => {
  const state = { type: "matchState", aAddress: "a", bAddress: "b", aCountry: "DE", bCountry: null, scoreA: 1, scoreB: 0, phase: "regulation", remainingMs: 90_000, kickoffRemainingMs: 0 };

  it("has its score and a clock that runs with the recording", () => {
    const { game } = fakeGame();
    const part = new MatchPart(game);
    part.clear();
    expect(part.board(1000, eye)).toBe("");
    tell(part, [[1000, state]]);
    expect(part.board(1000, eye)).toBe("🇩🇪 Ada 1 : 0 Bea · 1:30");
    expect(part.board(31_000, eye)).toBe("🇩🇪 Ada 1 : 0 Bea · 1:00");
    tell(part, [[32_000, { type: "matchGoal", scoreA: 1, scoreB: 1 }]]);
    expect(part.board(32_000, eye)).toContain("1 : 1");
    tell(part, [[40_000, { ...state, type: "matchEnded", scoreA: 2, scoreB: 1 }]]);
    expect(part.board(99_000, eye)).toBe("🇩🇪 Ada 2 : 1 Bea · over");
  });

  it("cheers only for a goal that just fell, and seats those who do not play", () => {
    const { game, asked } = fakeGame();
    const part = new MatchPart(game);
    part.clear();
    tell(part, [[1, state], [2, { type: "goalScored" }]]);
    part.draw(0, eye);
    expect(asked()).toEqual(expect.arrayContaining([["setWorldcupMatchParticipants", "a", "b"]]));
    tell(part, [[3, { type: "goalScored" }]], true);
    expect(asked()).toEqual([["worldcupCrowdCheer", 1]]);
    part.draw(0, eye);
    expect(asked()).toEqual([["setWorldcupAttackGoal", "a"]]);
  });

  it("points at the goal of the side whose eyes it is seen with, however the wallet is written", () => {
    const { game, asked } = fakeGame();
    const part = new MatchPart(game);
    part.clear();
    tell(part, [[1, { ...state, aAddress: "NQ11AAAABBBB", bAddress: "NQ22CCCCDDDD" }]]);
    const goalFor = (subject: string): unknown => {
      part.draw(1, { ...eye, subject });
      return asked().find(([what]) => what === "setWorldcupAttackGoal")![1];
    };
    expect(goalFor("NQ22 CCCC DDDD")).toBe("b");
    expect(goalFor("NQ11 AAAA BBBB")).toBe("a");
    expect(goalFor("NQ33 EEEE FFFF")).toBe(null);
  });
});

describe("the maze", () => {
  it("draws only the tiles that changed hands", () => {
    const { game, asked } = fakeGame();
    const part = new MazePart(game);
    part.clear(scene("canvas"));
    tell(part, [[1, { type: "canvasClaims", claims: [{ x: 1, z: 1, address: "a" }, { x: 2, z: 1, address: "b" }] }], [2, { type: "canvasClaim", x: 2, z: 1, address: "" }]]);
    part.draw();
    expect(asked()).toEqual([["applyCanvasClaim", 1, 1, "a"]]);
    tell(part, [[3, { type: "canvasClaim", x: 1, z: 1, address: "b" }], [3, { type: "canvasClaim", x: 5, z: 5, address: "a" }]]);
    part.draw();
    expect(asked()).toEqual([["applyCanvasClaim", 1, 1, "b"], ["applyCanvasClaim", 5, 5, "a"]]);
    // Back to before the last change: that one tile goes back too.
    part.clear(scene("canvas"));
    tell(part, [[1, { type: "canvasClaims", claims: [{ x: 1, z: 1, address: "a" }, { x: 5, z: 5, address: "a" }] }]]);
    part.draw();
    expect(asked()).toEqual([["applyCanvasClaim", 1, 1, "a"]]);
    tell(part, [[4, { type: "canvasClaim", x: -1, z: -1, address: "" }]]);
    part.draw();
    expect(asked()).toEqual([["clearAllCanvasClaims"]]);
  });

  it("counts down on the clock of the recording", () => {
    const part = new MazePart(fakeGame().game);
    part.clear(scene("canvas"));
    tell(part, [[1000, { type: "canvasCountdown", text: "3", msRemaining: 3000 }]]);
    expect(part.board(2000)).toBe("3");
    tell(part, [[4000, { type: "canvasTimer", timeRemaining: 60_000 }]]);
    expect(part.board(14_000)).toBe("Maze · 0:50");
    expect(part.board(70_000)).toBe("");
  });
});
