import { beforeEach, expect, it } from "vitest";
import type { PlaceNews, PlaceState } from "../communityGames/types.js";
import { BOUNCE, airMs, angleAt, peak } from "../../../server/src/communityGames/kinds/bounceRules.js";
import { BounceSolo, RIVAL } from "./bounceSolo.js";

type Up = { k: string; n: number; at: number; v: number; from: number; x: number; glow: number };
let now = 0;
let states: PlaceState[] = [];
let news: PlaceNews[] = [];
const solo = (dare: ConstructorParameters<typeof BounceSolo>[2] = null) => new BounceSolo("me", dare?.seed ?? "abcd", dare, () => now, "Rival", { state: (s) => void states.push(s), news: (n) => void news.push(n) });
const said = (): Up[] => news.splice(0).flatMap((n) => n.game!.what as Up[]);
beforeEach(() => {
  now = 5000;
  [states, news] = [[], []];
});

/** As the game does it: holds so that they come down upright after `turns`, and says so when they have landed. */
async function jump(s: BounceSolo, up: Up, turns: number): Promise<Up> {
  const air = airMs(up.v);
  let held: number[] = [];
  for (let until = 0; turns > 0 && until < air; until += 5) if (angleAt(up.v, up.from, [0, until], air) >= turns * 360) { held = [0, until]; break; }
  now += air + BOUNCE.contactMs;
  expect(await s.call("bounce.land", { n: up.n, held, x: up.x, lights: [], wave: 0 })).toBeNull();
  return said().find((w) => w.k === "up")!;
}

it("begins in the usual way to play, and gets higher with every clean landing", async () => {
  const s = solo();
  const first = s.state();
  expect([first.game.mode, first.choose, first.people.length, first.modes!.map((m) => m.id)]).toEqual(["standard", undefined, 1, ["standard", "infinite"]]);
  expect(await s.call("bounce.rest", { on: 0 })).toBeNull();
  let up = said().find((w) => w.k === "up")!;
  expect([up.v, s.low, s.best.standard]).toEqual([BOUNCE.v0, true, 0]);
  for (let i = 0; i < 8; i++) up = await jump(s, up, 1);
  expect(up.v).toBeGreaterThan(BOUNCE.v0 * 1.5);
  // High up there is something to lose.
  expect([s.low, s.best.standard > 80, s.best.infinite]).toEqual([false, true, 0]);
  const best = s.best.standard;
  // Upside down.
  now += airMs(up.v) + BOUNCE.contactMs;
  let half = 0;
  while (angleAt(up.v, up.from, [0, half], airMs(up.v)) < 540) half += 5;
  await s.call("bounce.land", { n: up.n, held: [0, half], x: up.x, lights: [], wave: 0 });
  const again = said().find((w) => w.k === "up")!;
  expect([again.v, s.low]).toEqual([BOUNCE.v0, true]);
  expect(s.best.standard).toBeGreaterThanOrEqual(best);
});

it("nobody jumps while nobody looks, and they begin anew when somebody does", async () => {
  const s = solo();
  await s.call("bounce.rest", { on: 0 });
  said();
  s.look(false);
  expect(said().map((w) => w.k)).toEqual(["rest"]);
  let answered = false;
  void s.call("bounce.rest", { on: 0 }).then(() => (answered = true));
  now += 60_000;
  s.tick();
  await Promise.resolve();
  expect([answered, said()]).toEqual([false, []]);
  s.look(true);
  await new Promise((r) => setTimeout(r));
  expect([answered, said().map((w) => w.k)]).toEqual([true, ["up"]]);
});

it("the other way to play is a place of its own, with a best of its own", async () => {
  const s = solo();
  s.best.standard = 200;
  expect(await s.call("place.mode", { mode: "nope" })).toBe("not-allowed");
  expect(await s.call("place.mode", { mode: "infinite" })).toBeNull();
  expect(states.map((x) => [x.game.mode, x.best.today, x.modes!.find((m) => m.mine)!.id])).toEqual([["infinite", 0, "infinite"]]);
});

it("the points to beat hang at their height in the way to play they are from", () => {
  const usual = solo({ seed: "k3v9x2a", points: 245 });
  expect(usual.state().marks).toEqual([{ address: RIVAL, name: "Rival", points: 245, ever: false }]);
  usual.best.standard = 245;
  expect(usual.beaten).toBe(false);
  usual.best.standard = 246;
  expect(usual.beaten).toBe(true);
  const endless = solo({ seed: "k3v9x2a", points: 3.2e17, infinite: true });
  expect([endless.way, endless.state().game.mode, endless.state().marks.length]).toEqual(["infinite", "infinite", 1]);
  // The lights hang in the same places for both.
  expect([solo({ seed: "k3v9x2a", points: 1 }).state().game.seed, solo({ seed: "other", points: 1 }).state().game.seed !== usual.state().game.seed]).toEqual([usual.state().game.seed, true]);
  expect(peak(BOUNCE.v0)).toBeLessThan(10);
});
