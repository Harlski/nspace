/** The games right from the front page: levels, presents, and the robot who plays along. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTranslator, setSharedTranslator } from "@nspace/i18n";
import { seeded } from "../../../server/src/hall/random.js";
import { standard } from "../../../server/src/communityGames/kinds/bounceRules.js";
import { framePlace, Faces } from "../communityGames/frame.js";
import type { PlaceState } from "../communityGames/types.js";
import type { HallRun } from "../connected/hallTypes.js";
import { BounceSolo } from "../post/bounceSolo.js";
import { GAMES } from "../post/games.js";
import { Solo } from "../post/solo.js";
import { frontGames, nextGames } from "./gameTiles.js";
import { Gifts } from "./gifts.js";
import { LEVELS, Levels } from "./levels.js";
import { ROBOT, Robot } from "./robot.js";
import { SlideRobot } from "./slideRobot.js";

vi.mock("../game/identiconDataUrl.js", () => ({ identiconDataUrl: async () => "data:,", drawnFace: () => {} }));

/** The throw that gets this high, in meters. */
const throwTo = (meters: number): number => {
  let v = 1;
  while (standard.meters(v) < meters) v += 0.01;
  return v;
};
const GAMES_ALONE = Object.keys(GAMES) as Array<keyof typeof GAMES>;
const jump = (n: number, meters: number) => ({ n, at: 0, v: throwTo(meters), rests: false });

beforeEach(() => {
  localStorage.clear();
  setSharedTranslator(createTranslator("en"));
  vi.useFakeTimers();
});

describe("hats", () => {
  const fresh = async () => {
    vi.resetModules();
    return import("./hats.js");
  };
  it("come one after the other, the last one is on their head, and they still have them tomorrow", async () => {
    const now = await fresh();
    expect([now.wears(), now.hats().length]).toEqual([null, 0]);
    const first = now.findHat();
    const second = now.findHat();
    expect(now.wears()).toBe(second);
    const later = await fresh();
    expect([later.hats(), later.wears()]).toEqual([[first, second], second]);
    for (let i = 2; i < later.HAT_COUNT; i++) expect(later.findHat()).not.toBeNull();
    expect([later.findHat(), new Set(later.hats()).size]).toEqual([null, later.HAT_COUNT]);
  });
  it("whatever is in the storage, only hats that exist count", async () => {
    localStorage.setItem("nspace_guest_hats_v1", '["crown","sword",4]');
    expect((await fresh()).hats()).toEqual(["crown"]);
    localStorage.setItem("nspace_guest_hats_v1", "{");
    expect((await fresh()).hats()).toEqual([]);
  });
});

describe("presents in the sky", () => {
  it("hang where the next jump gets, and open on the way up", () => {
    const [tell, gets] = [vi.fn(), vi.fn()];
    const gifts = new Gifts(tell, gets);
    gifts.flies(jump(1, 4), 0);
    expect(gifts.marks()).toEqual([]);
    gifts.flies(jump(2, 5), 0);
    const [hangs] = gifts.marks();
    expect([hangs!.gift, hangs!.points]).toEqual([true, 40]);
    gifts.flies(jump(3, 5), 0);
    expect(gets).not.toHaveBeenCalled();
    vi.advanceTimersByTime(standard.airMs(throwTo(5)) / 2);
    expect(gets).toHaveBeenCalledOnce();
    expect(gifts.marks()).toEqual([]);
    expect(tell).toHaveBeenCalledTimes(2);
    expect(gifts.found.count.textContent).toMatch(/^1\/\d+$/);
  });
  it("come down to whoever has fallen", () => {
    const gifts = new Gifts(() => {}, () => {});
    gifts.flies(jump(1, 20), 0);
    gifts.flies(jump(2, 20), 0);
    expect(gifts.marks()[0]!.points).toBe(160);
    gifts.flies(jump(3, 3), 0);
    expect(gifts.marks()[0]!.points).toBe(24);
  });
  it("are over once they have all hats", () => {
    const gifts = new Gifts(() => {}, () => {});
    for (let n = 1; n < 400; n++) {
      gifts.flies(jump(n, 5), 0);
      vi.advanceTimersByTime(3000);
    }
    expect(gifts.found.all).toBe(true);
    expect(gifts.marks()).toEqual([]);
  });
});

describe("levels", () => {
  it("one jump can get past more than one, and a new run begins at the first", () => {
    const heard: number[] = [];
    const levels = new Levels(() => {}, (n) => heard.push(n));
    expect(levels.marks()[0]).toMatchObject({ points: LEVELS[0], level: 1 });
    levels.flies(jump(1, LEVELS[1]! / 10 + 0.1), 0);
    vi.advanceTimersByTime(5000);
    expect([heard, levels.done, levels.marks()[0]!.level]).toEqual([[1, 2], 2, 3]);
    levels.clear();
    expect(levels.marks()[0]!.level).toBe(1);
  });
});

describe("Rusty", () => {
  const race = async (seed: string, act: (solo: Solo, now: number) => void = () => {}): Promise<HallRun> => {
    const solo = new Solo("slide", await GAMES.slide.rules(), "me", 0, new SlideRobot(seeded("7").next), { time: 60 });
    solo.start(seed, 0, false);
    for (let now = 0; now < 120_000; now += 50) {
      act(solo, now);
      const run = solo.tick(now);
      if (run?.phase === "over") return run;
    }
    throw new Error("It has no end.");
  };
  it("races them on the ice for a minute, and who got further has won", async () => {
    const run = await race("abcd");
    const rows = run.results!.rows;
    expect([run.mode, rows.map((r) => [r.name, r.me, r.place])]).toEqual(["together", [[ROBOT.name, false, 1], ["You", true, 2]]]);
    expect(rows[0]!.points).toBeGreaterThanOrEqual(100);
  });
  it("does not run away from somebody who gets nowhere", async () => {
    for (const seed of ["a", "b", "c", "d", "e"]) expect((await race(seed)).results!.rows[0]!.steps, seed).toBeLessThan(8);
  });

  it("jumps beside them, and nothing of it is theirs", async () => {
    let now = 1000;
    const news: Array<{ game?: Record<string, unknown> }> = [];
    const robot = Object.assign(new Robot(seeded("3").next, () => 5), ROBOT);
    const solo = new BounceSolo("me", "abcd", null, () => now, "", { state: () => {}, news: (n) => void news.push(n) }, robot);
    solo.hat = "hat:crown";
    expect(solo.state().people.map((p) => [p.address, p.hat])).toEqual([["me", "hat:crown"], ["robot", undefined]]);
    await solo.call("bounce.rest", { on: 0 });
    for (let i = 0; i < 1200; i++) {
      now += 16;
      solo.step();
    }
    const jumps = news.flatMap((n) => n.game!.what as Array<{ k: string; ref: string }>).filter((w) => w.k === "up" && w.ref === "p2");
    expect(jumps.length).toBeGreaterThan(5);
    expect(solo.best.standard).toBe(0);
  });
});

it("a game in a frame gets the hat as a picture, and never an address", () => {
  const drawn: string[] = [];
  const faces = new Faces((_, address) => void drawn.push(address));
  const one = { ref: "p1", address: "NQ01", name: "", here: true, points: 0 } as PlaceState["people"][number];
  const place = { people: [{ ...one, hat: "hat:crown" }, { ...one, ref: "p2" }], game: {}, marks: [], earlier: [], best: { ever: 0, today: 0 }, visitors: 1 } as unknown as PlaceState;
  const { players } = framePlace(place, faces) as { players: Array<{ hat?: string }> };
  expect(players.map((p) => p.hat)).toEqual(["f2", undefined]);
  expect(JSON.stringify(players)).not.toContain("NQ01");
  expect(drawn).toEqual(["NQ01", "hat:crown"]);
});

describe("the tiles of the games", () => {
  it("lead into the game out of its picture, and the next one is large", () => {
    const start = vi.fn();
    const front = frontGames(GAMES_ALONE, "me", start);
    expect(front.querySelectorAll("button").length).toBe(8);
    front.querySelectorAll("button")[1]!.click();
    expect(start).toHaveBeenCalledWith(GAMES_ALONE[1], expect.any(HTMLElement));
    const next = nextGames(GAMES_ALONE, "me", start);
    expect([...next.querySelectorAll("button")].map((b) => b.classList.contains("is-large"))).toEqual([true, false, false, false, false]);
    for (const b of next.querySelectorAll("button")) expect(b.textContent).toBeTruthy();
  });
});
