import { describe, expect, it } from "vitest";
import { postSeed, readDare } from "../../../server/src/hall/postLink.js";
import { GAMES } from "./games.js";
import { Solo, newSeed } from "./solo.js";

const TICK = 100;
/** These wait for the next move as long as it takes. The others end by themselves when nobody presses anything. */
const WAITING = ["slide", "hidden-path"];
function play(solo: Solo, from: number, ms = 400_000): number {
  let now = from;
  while (now < from + ms) {
    if (solo.tick((now += TICK))?.phase === "over") break;
  }
  return now;
}

describe.each(Object.keys(GAMES) as Array<keyof typeof GAMES>)("%s in a page alone", (id) => {
  it("waits for the first press, however long that takes", async () => {
    const solo = new Solo(id, await GAMES[id].rules(), "me");
    solo.start(postSeed(id, "abcd"), 0, true);
    const first = solo.tick(0)!;
    expect([first.phase, first.mode, first.game, first.players.length, first.players[0]!.me]).toEqual(["ready", "alone", id, 1, true]);
    solo.act({ to: [1, 1], t: 5 }, 5);
    for (let now = 0; now < 120_000; now += TICK) expect(solo.tick(now)?.phase ?? "ready").toBe("ready");
    expect([solo.waits, solo.goes]).toEqual([true, false]);
    solo.go(120_000);
    expect([solo.waits, solo.goes, solo.tick(120_000)!.phase]).toEqual([false, true, "go"]);
  });

  it("has the same layout for the same seed, and only ends by itself if it does in the hall", async () => {
    const rules = await GAMES[id].rules();
    const views = ["abcd", "abcd", "efgh"].map((seed) => {
      const solo = new Solo(id, rules, "me");
      solo.start(postSeed(id, seed), 0, false);
      const seen: string[] = [];
      for (let now = 0; now < 9000; now += TICK) {
        const run = solo.tick(now);
        if (run) seen.push(JSON.stringify(run));
      }
      return seen.join("\n");
    });
    expect(views[0]).toBe(views[1]);
    // The first floor of Paint Rush is empty every time.
    if (id !== "paint-rush") expect(views[0]).not.toBe(views[2]);
    const solo = new Solo(id, rules, "me");
    solo.start(postSeed(id, "abcd"), 0, false);
    play(solo, 0);
    expect(solo.goes).toBe(WAITING.includes(id));
  });
});

it("again begins by itself, as a run of its own, and knows the best one before", async () => {
  const solo = new Solo("crossfire", await GAMES.crossfire.rules(), "me");
  solo.start("a", 0, true);
  solo.go(0);
  const end = play(solo, 0);
  solo.best = 40;
  solo.start("b", end, false);
  const run = solo.tick(end)!;
  expect([run.id, run.phase, run.beat]).toEqual([2, "ready", { own: 40, top: null }]);
  expect(solo.tick(end + 1000)!.phase).toBe("go");
});

it("with a challenge, the points to beat are those of the other one, also after a better run", async () => {
  const solo = new Solo("slide", await GAMES.slide.rules(), "me", 120);
  solo.best = 500;
  solo.start("a", 0, true);
  expect(solo.tick(0)!.beat).toEqual({ own: 120, top: null });
});

it("every layout can be sent to somebody else", () => {
  for (let i = 0; i < 200; i++) expect(readDare("slide", `${newSeed()}-1`)).not.toBeNull();
});
